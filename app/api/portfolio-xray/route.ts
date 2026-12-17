import { NextRequest, NextResponse } from 'next/server';
import YahooFinance from 'yahoo-finance2';
import { z } from 'zod';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { getPortfolio } from '@/src/lib/db/portfolio';
import { analyzePortfolioXray, type XrayEnrichment, type XrayHistoryPoint } from '@/src/lib/portfolioXray/analysis';
import { VALUE_IDEA_UNIVERSE, type XrayValueCandidate } from '@/src/lib/portfolioXray/valueIdeas';
import { getStockQuote } from '@/src/services/yahooFinance';
import { cacheGet, cacheSet, CACHE_TTL } from '@/src/lib/cache';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey', 'ripHistorical'] });
const BENCHMARK = 'SPY';
const SYMBOL_RE = /^[A-Z][A-Z0-9.\-]{0,9}$/;
const VALUE_CANDIDATES_CACHE_KEY = 'portfolio-xray:value-candidates:v1';

const bodySchema = z.object({
  positions: z.array(z.object({
    symbol: z.string().trim().transform((s) => s.toUpperCase()).refine((s) => SYMBOL_RE.test(s), { message: 'Invalid symbol' }),
    shares: z.number().positive().max(1e9),
    purchasePrice: z.number().positive().optional(),
    purchaseDate: z.string().optional(),
    notes: z.string().max(500).optional(),
  })).max(40).optional(),
  force: z.boolean().optional(),
});

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index], index);
    }
  });
  await Promise.all(workers);
  return results;
}

async function fetchHistory(symbol: string): Promise<XrayHistoryPoint[]> {
  const from = new Date(Date.now() - 6 * 365 * 86400000);
  const result: any = await yf.chart(symbol, { period1: from, period2: new Date(), interval: '1d' }).catch(() => null);
  const quotes = result?.quotes || [];
  return quotes
    .map((q: any) => ({ date: q.date instanceof Date ? q.date.toISOString().slice(0, 10) : String(q.date || '').slice(0, 10), close: Number(q.close) }))
    .filter((p: XrayHistoryPoint) => /^\d{4}-\d{2}-\d{2}$/.test(p.date) && Number.isFinite(p.close) && p.close > 0)
    .sort((a: XrayHistoryPoint, b: XrayHistoryPoint) => a.date.localeCompare(b.date));
}

function asNumber(value: any): number | null {
  if (value === null || value === undefined) return null;
  const raw = typeof value === 'object' && 'raw' in value ? (value as any).raw : value;
  const number = Number(raw);
  return Number.isFinite(number) ? number : null;
}

async function fetchValueCandidates(force: boolean): Promise<XrayValueCandidate[]> {
  if (!force) {
    const cached = await cacheGet<XrayValueCandidate[]>(VALUE_CANDIDATES_CACHE_KEY);
    if (cached?.length) return cached;
  }
  const results = await mapLimit(VALUE_IDEA_UNIVERSE, 5, async (symbol): Promise<XrayValueCandidate | null> => {
    try {
      const data: any = await yf.quoteSummary(symbol, {
        modules: ['price', 'summaryDetail', 'defaultKeyStatistics', 'financialData', 'assetProfile'],
      });
      const price = asNumber(data?.price?.regularMarketPrice);
      if (price === null || price <= 0) return null;
      return {
        symbol,
        name: data?.price?.longName || data?.price?.shortName || symbol,
        sector: data?.assetProfile?.sector || 'Unknown',
        industry: data?.assetProfile?.industry || 'Unknown',
        price,
        marketCap: asNumber(data?.price?.marketCap) || 0,
        trailingPe: asNumber(data?.summaryDetail?.trailingPE),
        priceToBook: asNumber(data?.defaultKeyStatistics?.priceToBook),
        dividendYield: asNumber(data?.summaryDetail?.dividendYield),
        returnOnEquity: asNumber(data?.financialData?.returnOnEquity),
        debtToEquity: asNumber(data?.financialData?.debtToEquity),
        freeCashflow: asNumber(data?.financialData?.freeCashflow),
        fiftyTwoWeekHigh: asNumber(data?.summaryDetail?.fiftyTwoWeekHigh),
      };
    } catch {
      return null;
    }
  });
  const candidates = results.filter((candidate): candidate is XrayValueCandidate => candidate !== null);
  if (candidates.length) await cacheSet(VALUE_CANDIDATES_CACHE_KEY, candidates, CACHE_TTL.FUNDAMENTALS).catch(() => {});
  return candidates;
}

function alignToBenchmark(histories: Record<string, XrayHistoryPoint[]>, benchmark: XrayHistoryPoint[]): Record<string, XrayHistoryPoint[]> {
  const dates = benchmark.map((p) => p.date);
  const out: Record<string, XrayHistoryPoint[]> = {};
  for (const [symbol, series] of Object.entries(histories)) {
    if (symbol === BENCHMARK) {
      out[symbol] = benchmark;
      continue;
    }
    const byDate = new Map(series.map((p) => [p.date, p.close]));
    let last: number | null = null;
    let lastAge = 999;
    const fallback = series[0]?.close ?? 0;
    out[symbol] = dates.map((date) => {
      const value = byDate.get(date);
      if (typeof value === 'number') {
        last = value;
        lastAge = 0;
        return { date, close: value };
      }
      lastAge++;
      return { date, close: last !== null && lastAge <= 7 ? last : fallback };
    }).filter((p) => p.close > 0);
  }
  return out;
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid input', details: parsed.error.flatten() }, { status: 400 });
  }

  let positions = parsed.data.positions || [];
  if (positions.length === 0) {
    try {
      const dbPortfolio = await getPortfolio((session.user as any).id || session.user.email || '');
      positions = dbPortfolio
        .filter((p) => Number(p.shares) > 0)
        .map((p) => ({
          symbol: p.symbol.toUpperCase(),
          shares: Number(p.shares),
          purchasePrice: Number(p.purchasePrice) || undefined,
          purchaseDate: p.purchaseDate?.toISOString(),
          notes: p.notes || undefined,
        }));
    } catch {
      positions = [];
    }
  }

  const symbols = Array.from(new Set(positions.map((p) => p.symbol))).slice(0, 40);
  const allSymbols = Array.from(new Set([BENCHMARK, ...symbols]));
  const cacheKey = `portfolio-xray:${session.user.id}:${symbols.join(',')}`;
  if (!parsed.data.force) {
    const cached = await cacheGet<any>(cacheKey);
    if (cached) return NextResponse.json(cached);
  }

  const valueCandidatesPromise = fetchValueCandidates(!!parsed.data.force).catch(() => [] as XrayValueCandidate[]);
  const quotes: Record<string, XrayEnrichment> = {};
  const quoteErrors: string[] = [];
  await mapLimit(symbols, 5, async (symbol) => {
    try {
      const quote = await getStockQuote(symbol);
      quotes[symbol] = {
        name: quote.longName || quote.shortName || symbol,
        sector: quote.sector || 'Unknown',
        industry: quote.industry || 'Unknown',
        price: quote.regularMarketPrice > 0 ? quote.regularMarketPrice : 0,
      };
    } catch {
      quoteErrors.push(symbol);
    }
  });

  const benchmarkQuote = await getStockQuote(BENCHMARK).catch(() => null);
  quotes[BENCHMARK] = {
    name: benchmarkQuote?.longName || 'SPDR S&P 500 ETF Trust',
    sector: 'Broad market',
    industry: 'Index fund',
    price: benchmarkQuote?.regularMarketPrice || 0,
  };

  const histories: Record<string, XrayHistoryPoint[]> = {};
  await mapLimit(allSymbols, 5, async (symbol) => {
    try {
      histories[symbol] = await fetchHistory(symbol);
    } catch {
      histories[symbol] = [];
    }
  });

  const benchmarkHistory = histories[BENCHMARK] || [];
  if (benchmarkHistory.length < 30) {
    return NextResponse.json({ error: 'Not enough benchmark history to run the comparison', source: 'Yahoo Finance' }, { status: 502 });
  }
  const aligned = alignToBenchmark(histories, benchmarkHistory);
  const pricesBySymbol: Record<string, number> = {};
  for (const [symbol, info] of Object.entries(quotes)) pricesBySymbol[symbol] = info.price;

  const valueCandidates = await valueCandidatesPromise;
  const analysis = analyzePortfolioXray(positions, {
    benchmark: BENCHMARK,
    pricesBySymbol,
    historiesBySymbol: aligned,
    weightsBySymbol: {},
    enrichmentBySymbol: quotes,
    valueCandidates,
  });

  const response = {
    ...analysis,
    meta: {
      holdings: positions.length,
      symbols,
      benchmark: BENCHMARK,
      source: 'Yahoo Finance',
      quoteErrors,
      valueCandidates: valueCandidates.length,
      historyCoverage: Object.fromEntries(allSymbols.map((s) => [s, (histories[s] || []).length])),
      cached: false,
    },
  };
  await cacheSet(cacheKey, response, CACHE_TTL.SCREENER);
  return NextResponse.json(response);
}
