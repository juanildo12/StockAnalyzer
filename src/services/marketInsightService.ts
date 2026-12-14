// Market Insight Service — builds a MarketSnapshot from real providers.
//
// Sources: Yahoo Finance daily bars (indices, sectors, credit, volatility),
// a batch quote for breadth, the SPY options chain, and the shared Market
// Pulse cache. Everything is best-effort: a missing source degrades confidence
// and is reported in `notes`/`warnings` — nothing is fabricated.

import YahooFinance from 'yahoo-finance2';
import { getHistoricalData } from '@/src/services/yahooFinance';
import { fetchChainContracts, mapLimit } from '@/src/lib/options/gammaScreenerService';
import {
  computeGammaLevelsMulti,
  computeSkew,
  DEFAULT_POSITIONING,
} from '@/src/lib/options/gammaScreener';
import { computeBoth, type PcrContract } from '@/src/lib/options/pcr';
import { buildMarketPulsePayload } from '@/src/services/marketPulseService';
import { cacheGet, cacheSet } from '@/src/lib/cache';
import {
  BREADTH_SAMPLE,
  SECTOR_META,
  type Bar,
  type BarSeries,
  type MarketSnapshot,
  type OptionsSnapshot,
  type PulseContext,
  type QuoteLite,
} from '@/src/lib/market/insights';

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey', 'ripHistorical'] });

const HISTORY_DAYS = 400;

const INDEX_SYMBOLS: Array<{ symbol: string; name: string }> = [
  { symbol: 'SPY', name: 'S&P 500 (SPY)' },
  { symbol: 'QQQ', name: 'Nasdaq 100 (QQQ)' },
  { symbol: 'IWM', name: 'Russell 2000 (IWM)' },
  { symbol: 'RSP', name: 'Equal-weight S&P (RSP)' },
  { symbol: '^VIX', name: 'VIX' },
  { symbol: '^VIX3M', name: 'VIX3M' },
  { symbol: 'TLT', name: '20Y Treasuries (TLT)' },
  { symbol: 'HYG', name: 'High yield (HYG)' },
  { symbol: 'IEF', name: '7-10Y Treasuries (IEF)' },
  { symbol: 'GLD', name: 'Gold (GLD)' },
];

const SECTOR_SYMBOLS: Array<{ symbol: string; name: string }> = [
  { symbol: 'XLK', name: SECTOR_META.XLK.name },
  { symbol: 'XLC', name: SECTOR_META.XLC.name },
  { symbol: 'XLY', name: SECTOR_META.XLY.name },
  { symbol: 'XLF', name: SECTOR_META.XLF.name },
  { symbol: 'XLI', name: SECTOR_META.XLI.name },
  { symbol: 'XLB', name: SECTOR_META.XLB.name },
  { symbol: 'XLE', name: SECTOR_META.XLE.name },
  { symbol: 'XLV', name: SECTOR_META.XLV.name },
  { symbol: 'XLP', name: SECTOR_META.XLP.name },
  { symbol: 'XLU', name: SECTOR_META.XLU.name },
  { symbol: 'XLRE', name: SECTOR_META.XLRE.name },
];

function num(v: unknown): number | null {
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return Promise.race([
    promise,
    new Promise<null>(resolve => setTimeout(() => resolve(null), ms)),
  ]);
}

async function fetchBars(symbol: string): Promise<Bar[]> {
  try {
    const from = new Date(Date.now() - HISTORY_DAYS * 24 * 60 * 60 * 1000);
    const rows = await getHistoricalData(symbol, from, new Date(), true);
    return rows
      .filter(d => d && Number.isFinite(d.close) && d.close > 0)
      .map(d => ({
        date: d.date,
        open: num(d.open),
        high: num(d.high),
        low: num(d.low),
        close: d.close,
        volume: num(d.volume),
      }));
  } catch {
    return [];
  }
}

async function loadSeries(defs: Array<{ symbol: string; name: string }>): Promise<BarSeries[]> {
  const out = await mapLimit(defs, 6, async def => ({
    symbol: def.symbol,
    name: def.name,
    bars: await fetchBars(def.symbol),
  }));
  return out.filter(s => s.bars.length > 0);
}

async function loadQuotes(symbols: string[]): Promise<QuoteLite[]> {
  try {
    const raw: any = await yf.quote(symbols as any);
    const rows = Array.isArray(raw) ? raw : raw ? [raw] : [];
    return rows
      .filter((q: any) => q && q.symbol)
      .map((q: any) => ({
        symbol: String(q.symbol).toUpperCase(),
        name: q.longName || q.shortName || null,
        price: num(q.regularMarketPrice),
        changePct: num(q.regularMarketChangePercent),
        previousClose: num(q.regularMarketPreviousClose),
        volume: num(q.regularMarketVolume),
        avgVolume: num(q.averageDailyVolume3Month ?? q.averageDailyVolume10Day),
        high52w: num(q.fiftyTwoWeekHigh),
        low52w: num(q.fiftyTwoWeekLow),
        marketState: q.marketState ?? null,
      }));
  } catch {
    return [];
  }
}

function realizedVol20(closes: number[]): number | null {
  if (closes.length < 21) return null;
  const slice = closes.slice(-21);
  const rets: number[] = [];
  for (let i = 1; i < slice.length; i++) {
    if (slice[i - 1] > 0 && slice[i] > 0) rets.push(Math.log(slice[i] / slice[i - 1]));
  }
  if (rets.length < 5) return null;
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length - 1);
  return Math.sqrt(variance) * Math.sqrt(252);
}

async function loadOptions(spotFallback: number | null): Promise<OptionsSnapshot | null> {
  try {
    const { contracts, expirations, hadChain } = await fetchChainContracts('SPY', 4);
    if (!hadChain || contracts.length === 0) return null;

    const quote: any = await yf.quote('SPY').catch(() => null);
    const spot = num(quote?.regularMarketPrice) ?? spotFallback;
    if (spot == null || spot <= 0) return null;

    const pcrContracts: PcrContract[] = contracts.map(c => ({
      type: c.type,
      volume: c.volume,
      openInterest: c.oi,
    }));
    const pcr = computeBoth(pcrContracts);
    const gamma = computeGammaLevelsMulti(contracts, spot, 'all', DEFAULT_POSITIONING);
    const skew = computeSkew(contracts, spot, 30);

    return {
      symbol: 'SPY',
      spot,
      pcrVolume: pcr.volume,
      pcrOi: pcr.openInterest,
      gamma,
      skew,
      realizedVol20: null,
      asOf: new Date().toISOString().slice(0, 10),
      expirations,
    };
  } catch {
    return null;
  }
}

async function loadPulse(force: boolean): Promise<{ pulse: PulseContext | null; note: string | null }> {
  const KEY = 'market-pulse:v1';
  let payload: any = force ? null : await cacheGet<any>(KEY);
  if (!payload) {
    payload = await withTimeout(buildMarketPulsePayload(), 25000);
    if (payload) await cacheSet(KEY, payload, 600);
  }
  if (!payload || payload.score == null) {
    return { pulse: null, note: 'Market Pulse no disponible en este ciclo.' };
  }
  const forecasts: any[] = Array.isArray(payload.probabilities) ? payload.probabilities : [];
  const f5 = forecasts.find(h => h?.horizon === 5) || forecasts[0] || null;
  return {
    pulse: {
      score: num(payload.score),
      zone: payload.zone ?? null,
      pUp5d: f5?.pUp != null ? num(f5.pUp) : null,
      baselinePUp: f5?.baselinePUp != null ? num(f5.baselinePUp) : num(payload.baseline?.pUp),
      edgePp: f5?.edgePp != null ? num(f5.edgePp) : null,
    },
    note: null,
  };
}

export interface BuildSnapshotOptions {
  forcePulse?: boolean;
}

export async function buildMarketSnapshot(opts: BuildSnapshotOptions = {}): Promise<MarketSnapshot> {
  const notes: string[] = [];
  const warnings: string[] = [];

  const pulsePromise = loadPulse(!!opts.forcePulse);

  const [indexSeries, sectorSeries, quotes] = await Promise.all([
    loadSeries(INDEX_SYMBOLS),
    loadSeries(SECTOR_SYMBOLS),
    loadQuotes(BREADTH_SAMPLE),
  ]);

  const series: Record<string, BarSeries> = {};
  for (const s of indexSeries) series[s.symbol] = s;

  const spySeries = series['SPY'] || null;
  const spyBars = spySeries?.bars ?? [];
  const spyCloses = spyBars.map(b => b.close);
  const spySpot = spyBars.length ? spyBars[spyBars.length - 1].close : null;
  const asOf = spyBars.length ? spyBars[spyBars.length - 1].date : new Date().toISOString().slice(0, 10);

  if (!spySeries) warnings.push('No se pudo cargar la serie de SPY; faltan señales de precio y volatilidad.');
  if (sectorSeries.length < 5) warnings.push(`Cobertura sectorial parcial (${sectorSeries.length}/11 sectores).`);
  if (quotes.length < 10) warnings.push(`Muestra de amplitud pequeña (${quotes.length} símbolos).`);

  const options = await loadOptions(spySpot);
  if (!options) warnings.push('Cadena de opciones de SPY no disponible; se omiten señales de posicionamiento.');
  else options.realizedVol20 = realizedVol20(spyCloses);

  const { pulse, note } = await pulsePromise;
  if (note) notes.push(note);

  notes.push(`Snapshot con ${indexSeries.length} índices/ETFs, ${sectorSeries.length} sectores y ${quotes.length} acciones.`);

  return {
    asOf,
    series,
    sectors: sectorSeries,
    quotes,
    options,
    pulse,
    notes,
    warnings,
  };
}
