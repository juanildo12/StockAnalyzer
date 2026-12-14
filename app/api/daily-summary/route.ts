import { NextRequest, NextResponse } from 'next/server';
import { cacheGet, cacheSet } from '@/src/lib/cache';
import { buildMarketPulse } from '@/src/lib/market/pulse';
import {
  aggregateDailyNewsSentiment,
  buildDailySummary,
  type DailyEvent,
  type DailyPulse,
} from '@/src/lib/market/dailySummary';
import { etDateParts } from '@/src/lib/market/weeklySummary';
import { buildMarketPulsePayload, fetchPulseSeries } from '@/src/services/marketPulseService';
import { getEarningsCalendarChunked, getGeneralNews, getIPOCalendar } from '@/src/services/finnhubClient';
import { getMassiveIPOs, getMassiveMarketHolidays, getMassiveNews } from '@/src/services/massiveClient';
import { getEconomicEvents } from '@/src/services/tradingViewCalendar';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const CACHE_TTL = 300;

function pulseLite(payload: Awaited<ReturnType<typeof buildMarketPulsePayload>> | null): DailyPulse | null {
  if (!payload || payload.score == null) return null;
  const p5 = payload.probabilities?.find(p => p.horizon === 5) || null;
  return {
    score: payload.score,
    zone: payload.zone ?? null,
    delta5d: payload.delta5d ?? null,
    pUp5d: p5?.pUp ?? null,
    ciLow: p5?.ci95?.[0] ?? null,
    ciHigh: p5?.ci95?.[1] ?? null,
    baselinePUp: p5?.baselinePUp ?? null,
    edgePp: p5?.edgePp ?? null,
  };
}

async function fetchEvents(today: string): Promise<DailyEvent[]> {
  const results = await Promise.allSettled([
    getEconomicEvents(today, today, { minImportance: 0 }),
    getEarningsCalendarChunked(today, today),
    getIPOCalendar(today, today),
    getMassiveIPOs({ from: today, to: today, limit: 50 }),
    getMassiveMarketHolidays(),
  ]);

  const events: DailyEvent[] = [];
  const seen = new Set<string>();
  const push = (event: DailyEvent) => {
    if (event.iso !== today) return;
    const key = `${event.iso}:${event.type}:${event.title}`;
    if (seen.has(key)) return;
    seen.add(key);
    events.push(event);
  };

  const macro = results[0].status === 'fulfilled' ? results[0].value : [];
  for (const ev of macro) {
    if (!ev?.date || !ev?.title) continue;
    const importance = ev.importanceLabel === 'high' ? 90 : ev.importanceLabel === 'medium' ? 68 : 45;
    push({
      iso: String(ev.date).slice(0, 10),
      title: String(ev.title),
      type: 'economic',
      importance,
      emoji: '🌐',
    });
  }

  const earnings = results[1].status === 'fulfilled' ? results[1].value : [];
  for (const ev of earnings) {
    if (!ev?.date || !ev?.symbol) continue;
    push({
      iso: String(ev.date).slice(0, 10),
      title: `Resultados de ${ev.symbol}`,
      type: 'earnings',
      importance: 82,
      emoji: '📊',
      symbol: String(ev.symbol),
    });
  }

  const ipos = results[2].status === 'fulfilled' ? results[2].value : [];
  for (const ipo of ipos) {
    if (!ipo?.date || !ipo?.symbol) continue;
    push({
      iso: String(ipo.date).slice(0, 10),
      title: `IPO: ${ipo.name || ipo.symbol}`,
      type: 'ipo',
      importance: 68,
      emoji: '🚀',
      symbol: String(ipo.symbol),
    });
  }

  const massiveIpos = results[3].status === 'fulfilled' ? results[3].value : [];
  for (const ipo of massiveIpos) {
    if (!ipo?.listingDate || !ipo?.ticker) continue;
    push({
      iso: String(ipo.listingDate).slice(0, 10),
      title: `IPO: ${ipo.issuerName || ipo.ticker}`,
      type: 'ipo',
      importance: 68,
      emoji: '🚀',
      symbol: String(ipo.ticker),
    });
  }

  const holidays = results[4].status === 'fulfilled' ? results[4].value : [];
  const holidayByDate = new Map<string, any>();
  for (const holiday of holidays) {
    if (!holiday?.date || !holiday?.exchange) continue;
    if (holiday.exchange !== 'NYSE' && holiday.exchange !== 'NASDAQ') continue;
    if (!holidayByDate.has(holiday.date)) holidayByDate.set(holiday.date, holiday);
  }
  for (const holiday of Array.from(holidayByDate.values())) {
    const early = holiday.status === 'early-close';
    push({
      iso: String(holiday.date).slice(0, 10),
      title: `${early ? 'Cierre temprano' : 'Mercado cerrado'} · ${holiday.name || 'Festivo'}`,
      type: 'holiday',
      importance: 80,
      emoji: '🏖️',
    });
  }

  return events;
}

async function buildPayload() {
  const now = new Date();
  const et = etDateParts(now);
  const warnings: string[] = [];

  let series: Awaited<ReturnType<typeof fetchPulseSeries>> = {};
  let pulsePayload: Awaited<ReturnType<typeof buildMarketPulsePayload>> | null = null;
  try {
    series = await fetchPulseSeries();
    pulsePayload = {
      ...buildMarketPulse({ series, asOf: et.date }),
      source: 'Yahoo Finance (precios diarios de ETFs/índices)',
      updatedAt: now.toISOString(),
      notes: [],
    };
  } catch (err) {
    warnings.push(`Market Pulse no disponible: ${err instanceof Error ? err.message : 'unknown'}`);
  }

  const [events, news] = await Promise.all([
    fetchEvents(et.date).catch(() => [] as DailyEvent[]),
    Promise.allSettled([
      getMassiveNews({ limit: 30 }),
      getGeneralNews(),
    ]).then(([a, b]) => [
      ...(a.status === 'fulfilled' ? a.value : []),
      ...(b.status === 'fulfilled' ? b.value : []),
    ]),
  ]);

  const payload = buildDailySummary({
    asOf: now,
    series,
    pulse: pulseLite(pulsePayload),
    events,
    newsSentiment: aggregateDailyNewsSentiment(news as Array<{ sentiment?: string | null }>),
  });

  if (events.length === 0) warnings.push('Calendario de hoy sin eventos disponibles.');

  return {
    ...payload,
    source: 'Yahoo Finance + Finnhub + Massive + TradingView',
    updatedAt: now.toISOString(),
    notes: [
      'La lectura usa el último cierre disponible y los eventos conocidos del día; no es una predicción garantizada.',
      ...payload.notes,
    ],
    warnings: [...warnings, ...payload.warnings],
  };
}

export async function GET(req: NextRequest) {
  const force = req.nextUrl.searchParams.get('force') === '1';
  const now = new Date();
  const et = etDateParts(now);
  const slot = Math.floor(now.getTime() / (5 * 60 * 1000));
  const key = `daily-summary:v8:${et.date}:${slot}`;

  if (!force) {
    const cached = await cacheGet<any>(key);
    if (cached) return NextResponse.json({ ...cached, cached: true });
  }

  try {
    const payload = await buildPayload();
    await cacheSet(key, payload, CACHE_TTL);
    return NextResponse.json({ ...payload, cached: false });
  } catch (err) {
    console.error('[daily-summary] error:', err);
    return NextResponse.json(
      { error: 'No se pudo construir el resumen diario', detail: err instanceof Error ? err.message : 'unknown' },
      { status: 502 }
    );
  }
}
