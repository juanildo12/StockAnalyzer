import { NextRequest, NextResponse } from 'next/server';
import YahooFinance from 'yahoo-finance2';
import { cacheGet, cacheSet } from '@/src/lib/cache';
import {
  buildPriceVsEps,
  type AnnualFundamentalPoint,
  type PricePoint,
  type PriceVsEpsModel,
  type TtmFundamentalPoint,
} from '@/src/lib/valuation/priceVsEps';
import { buildRevenuePe, type RevenuePeModel } from '@/src/lib/valuation/revenuePe';
import { getSecFundamentals } from '@/src/services/secFundamentals';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey', 'ripHistorical'] });
const CACHE_TTL = 600;
const SYMBOL_RE = /^[A-Z][A-Z0-9.\-]{0,9}$/;

function isoDate(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'number' && Number.isFinite(value)) {
    return new Date(value).toISOString().slice(0, 10);
  }
  if (typeof value === 'string') return value.slice(0, 10);
  return '';
}

function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function rowRevenue(row: any): number | null {
  return finite(row?.totalRevenue) ?? finite(row?.operatingRevenue) ?? finite(row?.revenues);
}

function rowShares(row: any): number | null {
  return (
    finite(row?.dilutedAverageShares) ??
    finite(row?.basicAverageShares) ??
    finite(row?.ordinarySharesNumber) ??
    finite(row?.shareIssued)
  );
}

function rowEps(row: any): number | null {
  const direct = finite(row?.dilutedEPS) ?? finite(row?.basicEPS);
  if (direct != null) return direct;
  const net =
    finite(row?.dilutedNIAvailtoComStockholders) ??
    finite(row?.netIncomeCommonStockholders) ??
    finite(row?.netIncome);
  const shares = rowShares(row);
  return net != null && shares != null && shares > 0 ? net / shares : null;
}

function fiscalYearEndValue(value: unknown): string | null {
  const iso = isoDate(value);
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso.slice(5);
  if (typeof value === 'string' && /^\d{1,2}-\d{1,2}$/.test(value)) return value;
  if (typeof value === 'string' && value.trim()) return value.trim();
  return null;
}

function jsonResponse(data: unknown, status = 200) {
  const res = NextResponse.json(data, { status });
  res.headers.set('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  return res;
}

export async function GET(request: NextRequest) {
  const symbol = request.nextUrl.searchParams.get('symbol')?.trim().toUpperCase() || '';
  if (!SYMBOL_RE.test(symbol)) {
    return jsonResponse({ error: 'Símbolo inválido' }, 400);
  }

  const force = request.nextUrl.searchParams.get('force') === '1';
  const cacheKey = `price-vs-eps:v3:${symbol}`;
  if (!force) {
    const cached = await cacheGet<PriceVsEpsModel & { revenuePe?: RevenuePeModel | null; updatedAt: string }>(cacheKey);
    if (cached) return jsonResponse({ ...cached, _cached: true });
  }

  try {
    const now = new Date();
    const start = new Date(now.getTime() - 11 * 365 * 24 * 60 * 60 * 1000);

    const [chart, chartLong, quote, summary, annualRaw, ttmRaw, quarterlyRaw] = await Promise.all([
      (yf as any).chart(symbol, { period1: start, period2: now, interval: '1d', events: 'split' }).catch(() => null),
      (yf as any)
        .chart(symbol, {
          period1: new Date(now.getTime() - 30 * 365 * 24 * 60 * 60 * 1000),
          period2: now,
          interval: '1mo',
          events: 'split',
        })
        .catch(() => null),
      (yf as any).quote(symbol).catch(() => null),
      (yf as any).quoteSummary(symbol, {
        modules: ['defaultKeyStatistics', 'financialData', 'summaryDetail', 'earningsTrend', 'price', 'assetProfile'],
      }).catch(() => null),
      (yf as any).fundamentalsTimeSeries(symbol, {
        period1: start,
        period2: now,
        module: 'financials',
        type: 'annual',
      }, { validateResult: false }).catch(() => []),
      (yf as any).fundamentalsTimeSeries(symbol, {
        period1: start,
        period2: now,
        module: 'financials',
        type: 'trailing',
      }, { validateResult: false }).catch(() => []),
      (yf as any).fundamentalsTimeSeries(symbol, {
        period1: start,
        period2: now,
        module: 'financials',
        type: 'quarterly',
      }, { validateResult: false }).catch(() => []),
    ]);

    if (!quote && !chart) {
      return jsonResponse({ error: `Ticker "${symbol}" no encontrado` }, 404);
    }

    const dks = summary?.defaultKeyStatistics || {};
    const fd = summary?.financialData || {};
    const sd = summary?.summaryDetail || {};
    const summaryPrice = summary?.price || {};
    const profile = summary?.assetProfile || {};
    const trend = Array.isArray(summary?.earningsTrend?.trend) ? summary.earningsTrend.trend : [];
    const forwardTrend = trend.find((item: any) => item?.period === '0y') ?? trend.find((item: any) => item?.period === '+1y');
    const financialCurrency = typeof fd?.financialCurrency === 'string' ? fd.financialCurrency : null;
    const fiscalYearEnd =
      fiscalYearEndValue(dks?.nextFiscalYearEnd) ??
      fiscalYearEndValue(dks?.lastFiscalYearEnd) ??
      (typeof profile?.fiscalYearEnd === 'string' ? profile.fiscalYearEnd : null);

    const splitEventsRaw = chartLong?.events?.splits ?? chart?.events?.splits ?? [];
    const splits = (Array.isArray(splitEventsRaw) ? splitEventsRaw : [])
      .map((row: any) => ({
        date: isoDate(row?.date),
        numerator: finite(row?.numerator) ?? 1,
        denominator: finite(row?.denominator) ?? 1,
      }))
      .filter((row: { date: string }) => row.date);

    const sec = await getSecFundamentals(symbol, fiscalYearEnd, splits).catch(() => null);

    const priceSeries: PricePoint[] = (chart?.quotes || [])
      .map((row: any) => ({
        date: isoDate(row?.date),
        close: finite(row?.close) ?? 0,
      }))
      .filter((row: PricePoint) => row.date && row.close > 0);
    const longPriceSeries: PricePoint[] = (chartLong?.quotes || [])
      .map((row: any) => ({
        date: isoDate(row?.date),
        close: finite(row?.close) ?? 0,
      }))
      .filter((row: PricePoint) => row.date && row.close > 0);
    const valuationPriceSeries = [...longPriceSeries, ...priceSeries];

    const annual: AnnualFundamentalPoint[] = (Array.isArray(annualRaw) ? annualRaw : [])
      .map((row: any) => ({
        date: isoDate(row?.date),
        eps: rowEps(row),
        dilutedEps: finite(row?.dilutedEPS),
        basicEps: finite(row?.basicEPS),
        revenue: rowRevenue(row),
        shares: rowShares(row),
        currency: financialCurrency,
      }))
      .filter((row: AnnualFundamentalPoint) => row.date && (row.eps != null || row.revenue != null));

    const ttm: TtmFundamentalPoint[] = (Array.isArray(ttmRaw) ? ttmRaw : [])
      .map((row: any) => ({
        date: isoDate(row?.date),
        eps: rowEps(row),
        revenue: rowRevenue(row),
        shares: rowShares(row),
        currency: financialCurrency,
      }))
      .filter((row: TtmFundamentalPoint) => row.date);

    const quarterlyFallback = (Array.isArray(quarterlyRaw) ? quarterlyRaw : [])
      .map((row: any) => ({
        date: isoDate(row?.date),
        revenue: rowRevenue(row),
        eps: rowEps(row),
        shares: rowShares(row),
        source: 'yahoo' as const,
      }))
      .filter((row: { date: string; revenue: number | null; eps: number | null }) => row.date && (row.revenue != null || row.eps != null));

    const currentPrice =
      finite(quote?.regularMarketPrice) ?? finite(summaryPrice?.regularMarketPrice) ?? finite(fd?.currentPrice);
    const currentEps = finite(dks?.trailingEps) ?? finite(dks?.epsTrailingTwelveMonths);
    const currentForwardEps = finite(dks?.forwardEps) ?? finite(forwardTrend?.earningsEstimate?.avg);
    const currency =
      typeof summaryPrice?.currency === 'string'
        ? summaryPrice.currency
        : typeof quote?.currency === 'string'
          ? quote.currency
          : null;

    const model = buildPriceVsEps({
      symbol,
      priceSeries,
      annual,
      ttm,
      current: {
        price: currentPrice,
        eps: currentEps,
        forwardEps: currentForwardEps,
        forwardGrowthPct: finite(forwardTrend?.growth) != null ? (finite(forwardTrend?.growth) as number) * 100 : null,
        revenuePerShare: finite(fd?.revenuePerShare),
        peRatio: finite(quote?.trailingPE) ?? finite(sd?.trailingPE),
        currency,
        financialCurrency,
        fiscalYearEnd,
      },
      asOf: new Date().toISOString().slice(0, 10),
    });

    const estimates = trend
      .filter((item: any) => ['0q', '+1q', '0y', '+1y'].includes(String(item?.period)))
      .map((item: any) => ({
        period: String(item?.period),
        endDate: isoDate(item?.endDate),
        revenue: finite(item?.revenueEstimate?.avg),
        eps: finite(item?.earningsEstimate?.avg),
      }))
      .filter((row: { endDate: string }) => row.endDate);

    let revenuePe: RevenuePeModel | null = null;
    try {
      const secActuals = (sec?.quarters ?? []).map((row) => ({
        date: row.date,
        revenue: row.revenue,
        eps: row.eps,
        shares: row.shares,
        fiscalYear: row.fiscalYear,
        fiscalQuarter: row.fiscalQuarter,
        filed: row.filed,
        epsAdjusted: true,
        source: 'sec' as const,
      }));
      const secRevenueCount = secActuals.filter((row) => row.revenue != null).length;
      const actuals = secRevenueCount >= 4 ? secActuals : quarterlyFallback;

      revenuePe = buildRevenuePe({
        actuals,
        estimates,
        prices: valuationPriceSeries,
        currentPrice,
        splits,
        fiscalYearEnd,
        forwardEpsCurrent: currentForwardEps,
        currency: currency ?? financialCurrency,
        asOf: new Date().toISOString().slice(0, 10),
      });
    } catch {
      revenuePe = null;
    }

    const payload = { ...model, revenuePe, updatedAt: new Date().toISOString() };
    if (model.available) {
      await cacheSet(cacheKey, payload, CACHE_TTL);
    } else {
      await cacheSet(cacheKey, payload, 120);
    }

    return jsonResponse(payload);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Unknown error';
    return jsonResponse({ error: message }, 500);
  }
}
