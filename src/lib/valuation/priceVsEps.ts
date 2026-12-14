export interface PricePoint {
  date: string;
  close: number;
}

export interface AnnualFundamentalPoint {
  date: string;
  eps?: number | null;
  dilutedEps?: number | null;
  basicEps?: number | null;
  revenue?: number | null;
  shares?: number | null;
  currency?: string | null;
}

export interface TtmFundamentalPoint {
  date: string;
  eps?: number | null;
  revenue?: number | null;
  shares?: number | null;
  currency?: string | null;
}

export interface CurrentFundamentals {
  price?: number | null;
  eps?: number | null;
  forwardEps?: number | null;
  forwardGrowthPct?: number | null;
  revenuePerShare?: number | null;
  peRatio?: number | null;
  currency?: string | null;
  financialCurrency?: string | null;
  fiscalYearEnd?: string | null;
}

export interface ValuationCriteria {
  undervaluedMosPct?: number;
  overvaluedMosPct?: number;
  minQualityScore?: number;
}

export interface PriceVsEpsInput {
  symbol: string;
  priceSeries: PricePoint[];
  annual: AnnualFundamentalPoint[];
  ttm?: TtmFundamentalPoint[];
  current?: CurrentFundamentals;
  asOf?: string;
  maxSeriesPoints?: number;
  criteria?: ValuationCriteria;
}

export type PriceVsEpsVerdict = 'undervalued' | 'fair' | 'overvalued' | 'unavailable';
export type EpsBasis = 'diluted' | 'basic' | 'reported';
export type ScenarioKey = 'bear' | 'base' | 'bull';
export type DataQualityLevel = 'high' | 'medium' | 'low';
export type CheckStatus = 'pass' | 'warn' | 'fail';

export interface PriceVsEpsSeriesPoint {
  date: string;
  price: number;
  eps: number | null;
  pe: number | null;
  fairValue: number | null;
  fairLow: number | null;
  fairHigh: number | null;
  fairBear: number | null;
  fairBase: number | null;
  fairBull: number | null;
  sourcePeriodEnd: string | null;
  fundamentalKind: 'annual' | 'current' | null;
  aboveFair: boolean | null;
}

export interface AnnualEpsVpsPoint {
  date: string;
  fiscalYear: number;
  eps: number;
  dilutedEps: number | null;
  basicEps: number | null;
  epsBasis: EpsBasis;
  revenue: number | null;
  shares: number | null;
  vps: number | null;
  growthPct: number | null;
}

export interface PeStats {
  window: '5y' | '10y';
  available: boolean;
  complete: boolean;
  observations: number;
  coverageYears: number;
  startDate: string | null;
  endDate: string | null;
  median: number | null;
  average: number | null;
  p25: number | null;
  p75: number | null;
  min: number | null;
  max: number | null;
  warning: string | null;
}

export interface ValuationScenario {
  key: ScenarioKey;
  label: string;
  multiple: number | null;
  fairValue: number | null;
  upsidePct: number | null;
  marginOfSafetyPct: number | null;
  method: 'historical_percentiles' | 'current_multiple_sensitivity' | 'unavailable';
  estimated: boolean;
  basis: string;
}

export interface EpsGrowthAnalysis {
  yoyPct: number | null;
  cagr3yPct: number | null;
  cagr5yPct: number | null;
  ttmYoYPct: number | null;
  ttmVsAnnualPct: number | null;
  forwardGrowthPct: number | null;
  epsBasis: EpsBasis | 'mixed';
  warning: string | null;
}

export interface ForwardValuation {
  available: boolean;
  eps: number | null;
  currentForwardPe: number | null;
  multipleUsed: number | null;
  fairValue: number | null;
  upsidePct: number | null;
  marginOfSafetyPct: number | null;
  method: 'forward_eps_x_reference_pe' | 'unavailable';
  reason: string | null;
}

export interface PegMetric {
  available: boolean;
  value: number | null;
  growthPct: number | null;
  growthSource: 'annual_yoy' | 'forward_growth' | null;
  interpretation: string | null;
  reason: string | null;
}

export interface DataQualityCheck {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

export interface DataQuality {
  score: number;
  level: DataQualityLevel;
  checks: DataQualityCheck[];
}

export interface PriceVsEpsModel {
  available: boolean;
  reason: string | null;
  symbol: string;
  currentPrice: number | null;
  epsTtm: number | null;
  epsForward: number | null;
  vps: number | null;
  peRatio: number | null;
  referencePe: number | null;
  peLow: number | null;
  peHigh: number | null;
  fairValue: number | null;
  fairLow: number | null;
  fairHigh: number | null;
  upsidePct: number | null;
  marginOfSafetyPct: number | null;
  verdict: PriceVsEpsVerdict;
  classificationExplanation: string;
  scenarios: Record<ScenarioKey, ValuationScenario>;
  peHistory: {
    fiveYear: PeStats;
    tenYear: PeStats;
    currentPe: number | null;
  };
  growth: EpsGrowthAnalysis;
  forwardValuation: ForwardValuation;
  peg: PegMetric;
  quality: DataQuality;
  series: PriceVsEpsSeriesPoint[];
  annual: AnnualEpsVpsPoint[];
  meta: {
    source: string;
    observations: number;
    periodStart: string | null;
    periodEnd: string | null;
    warnings: string[];
    priceBasis: string;
    currency: string | null;
    financialCurrency: string | null;
    fiscalYearEnd: string | null;
    reportingLagDays: number;
    asOf: string;
    criteria: Required<ValuationCriteria>;
  };
}

const REPORTING_LAG_DAYS = 60;
const MIN_PE = 3;
const MAX_PE = 200;
const DEFAULT_MAX_SERIES_POINTS = 1800;
const DEFAULT_UNDERVALUED_MOS_PCT = 10;
const DEFAULT_OVERVALUED_MOS_PCT = -10;
const DEFAULT_MIN_QUALITY_SCORE = 55;
const DAY_MS = 24 * 60 * 60 * 1000;

function dayMs(iso: string): number {
  return Date.parse(`${iso}T00:00:00Z`);
}

function addDays(iso: string, days: number): string {
  return new Date(dayMs(iso) + days * DAY_MS).toISOString().slice(0, 10);
}

function addYears(iso: string, years: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCFullYear(date.getUTCFullYear() + years);
  return date.toISOString().slice(0, 10);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPositive(value: unknown): value is number {
  return isFiniteNumber(value) && value > 0;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function percentile(values: number[], p: number): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  if (sorted.length === 1) return sorted[0];
  const index = (sorted.length - 1) * p;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower);
}

function average(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function sampleSeries<T>(series: T[], maxPoints: number): T[] {
  if (maxPoints < 3 || series.length <= maxPoints) return series;
  const sampled: T[] = [];
  for (let i = 0; i < maxPoints; i++) {
    const index = Math.round((i * (series.length - 1)) / (maxPoints - 1));
    sampled.push(series[index]);
  }
  return sampled;
}

function pctChange(current: number, previous: number): number | null {
  if (!isFiniteNumber(current) || !isFiniteNumber(previous) || previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

function cagr(series: Array<{ eps: number }>, years: number): number | null {
  if (series.length < years + 1) return null;
  const slice = series.slice(-(years + 1));
  if (slice.some((point) => !isPositive(point.eps))) return null;
  const first = slice[0].eps;
  const last = slice[slice.length - 1].eps;
  return (Math.pow(last / first, 1 / years) - 1) * 100;
}

function safeMargin(fairValue: number | null, price: number | null): number | null {
  if (!isPositive(fairValue) || !isPositive(price)) return null;
  return ((fairValue - price) / fairValue) * 100;
}

function safeUpside(fairValue: number | null, price: number | null): number | null {
  if (!isPositive(fairValue) || !isPositive(price)) return null;
  return ((fairValue - price) / price) * 100;
}

function uniqueStrings(values: string[]): string[] {
  return Array.from(new Set(values.filter(Boolean)));
}

interface NormalizedAnnual {
  date: string;
  fiscalYear: number;
  eps: number | null;
  dilutedEps: number | null;
  basicEps: number | null;
  epsBasis: EpsBasis;
  revenue: number | null;
  shares: number | null;
  vps: number | null;
  currency: string | null;
  availableAt: string;
}

interface NormalizedTtm {
  date: string;
  eps: number | null;
  revenue: number | null;
  shares: number | null;
  currency: string | null;
  availableAt: string;
}

interface ValuationPoint {
  date: string;
  price: number;
  eps: number;
  pe: number;
  sourcePeriodEnd: string;
  fundamentalKind: 'annual' | 'current';
}

function emptyScenario(key: ScenarioKey, label: string): ValuationScenario {
  return {
    key,
    label,
    multiple: null,
    fairValue: null,
    upsidePct: null,
    marginOfSafetyPct: null,
    method: 'unavailable',
    estimated: false,
    basis: 'Sin múltiplo histórico disponible.',
  };
}

function emptyStats(window: '5y' | '10y'): PeStats {
  return {
    window,
    available: false,
    complete: false,
    observations: 0,
    coverageYears: 0,
    startDate: null,
    endDate: null,
    median: null,
    average: null,
    p25: null,
    p75: null,
    min: null,
    max: null,
    warning: null,
  };
}

function emptyGrowth(): EpsGrowthAnalysis {
  return {
    yoyPct: null,
    cagr3yPct: null,
    cagr5yPct: null,
    ttmYoYPct: null,
    ttmVsAnnualPct: null,
    forwardGrowthPct: null,
    epsBasis: 'reported',
    warning: null,
  };
}

function emptyForward(): ForwardValuation {
  return {
    available: false,
    eps: null,
    currentForwardPe: null,
    multipleUsed: null,
    fairValue: null,
    upsidePct: null,
    marginOfSafetyPct: null,
    method: 'unavailable',
    reason: null,
  };
}

function emptyPeg(): PegMetric {
  return {
    available: false,
    value: null,
    growthPct: null,
    growthSource: null,
    interpretation: null,
    reason: null,
  };
}

function emptyQuality(): DataQuality {
  return { score: 0, level: 'low', checks: [] };
}

function normalizeAnnual(rows: AnnualFundamentalPoint[]): {
  annual: NormalizedAnnual[];
  duplicates: number;
  mixedBasis: boolean;
} {
  const byDate = new Map<string, NormalizedAnnual>();
  let duplicates = 0;
  const bases = new Set<EpsBasis>();

  for (const row of rows) {
    const date = typeof row.date === 'string' ? row.date.slice(0, 10) : '';
    if (!date || !isFiniteNumber(dayMs(date))) continue;

    const dilutedEps = isFiniteNumber(row.dilutedEps) ? row.dilutedEps : null;
    const basicEps = isFiniteNumber(row.basicEps) ? row.basicEps : null;
    const fallbackEps = isFiniteNumber(row.eps) ? row.eps : null;
    const eps = dilutedEps ?? basicEps ?? fallbackEps;
    const epsBasis: EpsBasis = dilutedEps != null ? 'diluted' : basicEps != null ? 'basic' : 'reported';
    const revenue = isFiniteNumber(row.revenue) ? row.revenue : null;
    const shares = isFiniteNumber(row.shares) ? row.shares : null;
    const point: NormalizedAnnual = {
      date,
      fiscalYear: Number(date.slice(0, 4)),
      eps,
      dilutedEps,
      basicEps,
      epsBasis,
      revenue,
      shares,
      vps: revenue != null && shares != null && shares > 0 ? revenue / shares : null,
      currency: row.currency ?? null,
      availableAt: addDays(date, REPORTING_LAG_DAYS),
    };

    if (byDate.has(date)) duplicates += 1;
    byDate.set(date, point);
    if (eps != null) bases.add(epsBasis);
  }

  return {
    annual: Array.from(byDate.values()).sort((a, b) => dayMs(a.date) - dayMs(b.date)),
    duplicates,
    mixedBasis: bases.size > 1,
  };
}

function normalizeTtm(rows: TtmFundamentalPoint[]): NormalizedTtm[] {
  const byDate = new Map<string, NormalizedTtm>();
  for (const row of rows) {
    const date = typeof row.date === 'string' ? row.date.slice(0, 10) : '';
    if (!date || !isFiniteNumber(dayMs(date))) continue;
    const eps = isFiniteNumber(row.eps) ? row.eps : null;
    const revenue = isFiniteNumber(row.revenue) ? row.revenue : null;
    const shares = isFiniteNumber(row.shares) ? row.shares : null;
    byDate.set(date, {
      date,
      eps,
      revenue,
      shares,
      currency: row.currency ?? null,
      availableAt: addDays(date, REPORTING_LAG_DAYS),
    });
  }
  return Array.from(byDate.values()).sort((a, b) => dayMs(a.date) - dayMs(b.date));
}

function buildAnnualTable(annual: NormalizedAnnual[]): AnnualEpsVpsPoint[] {
  const usable = annual.filter((point) => isFiniteNumber(point.eps));
  return usable.slice(-10).map((point, index, rows) => {
    const previous = index > 0 ? rows[index - 1] : null;
    return {
      date: point.date,
      fiscalYear: point.fiscalYear,
      eps: point.eps as number,
      dilutedEps: point.dilutedEps,
      basicEps: point.basicEps,
      epsBasis: point.epsBasis,
      revenue: point.revenue,
      shares: point.shares,
      vps: point.vps,
      growthPct: previous ? pctChange(point.eps as number, previous.eps as number) : null,
    };
  });
}

function findFundamentalAt(
  date: string,
  annual: NormalizedAnnual[]
): NormalizedAnnual | null {
  let found: NormalizedAnnual | null = null;
  for (const point of annual) {
    if (point.availableAt <= date && isFiniteNumber(point.eps)) {
      found = point;
    } else if (point.availableAt > date) {
      break;
    }
  }
  return found;
}

function computePeStats(
  points: ValuationPoint[],
  window: '5y' | '10y',
  asOf: string
): PeStats {
  const years = window === '5y' ? 5 : 10;
  const cutoff = addYears(asOf, -years);
  const start = dayMs(cutoff);
  const end = dayMs(asOf);
  const allWindowPoints = points.filter((point) => {
    const time = dayMs(point.date);
    return time >= start && time <= end;
  });
  const valid = allWindowPoints
    .map((point) => point.pe)
    .filter((pe) => isFiniteNumber(pe) && pe >= MIN_PE && pe <= MAX_PE);

  const firstDate = points[0]?.date ?? null;
  const lastDate = points[points.length - 1]?.date ?? null;
  const coverageYears = firstDate && lastDate
    ? Math.max(0, (dayMs(lastDate) - dayMs(firstDate)) / (365.25 * DAY_MS))
    : 0;
  const complete = coverageYears >= years - 0.5;
  const available = valid.length >= 20 && (window === '5y' || complete);

  let warning: string | null = null;
  if (!available && valid.length > 0) {
    warning = window === '10y'
      ? 'No hay cobertura histórica suficiente para un P/E de 10 años; no se extrapola.'
      : 'No hay suficientes observaciones válidas de P/E para este periodo.';
  } else if (!complete && available) {
    warning = `Cobertura parcial (${coverageYears.toFixed(1)} años): los estadísticos de ${window === '5y' ? '5' : '10'} años se calculan solo con el histórico disponible.`;
  }

  return {
    window,
    available,
    complete,
    observations: valid.length,
    coverageYears,
    startDate: firstDate,
    endDate: lastDate,
    median: available ? median(valid) : null,
    average: available ? average(valid) : null,
    p25: available ? percentile(valid, 0.25) : null,
    p75: available ? percentile(valid, 0.75) : null,
    min: available ? Math.min(...valid) : null,
    max: available ? Math.max(...valid) : null,
    warning,
  };
}

function buildValuationPoints(
  prices: PricePoint[],
  annual: NormalizedAnnual[],
  asOf: string,
  currentEps: number | null,
  currentPrice: number
): PriceVsEpsSeriesPoint[] {
  return prices.map((pricePoint) => {
    const fundamental = findFundamentalAt(pricePoint.date, annual);
    const useCurrent = pricePoint.date === asOf && isPositive(currentEps);
    const eps = useCurrent ? currentEps : fundamental?.eps ?? null;
    const usableEps = isPositive(eps) ? eps : null;
    const pe = usableEps != null ? pricePoint.close / usableEps : null;
    return {
      date: pricePoint.date,
      price: pricePoint.close,
      eps: usableEps,
      pe,
      fairValue: null,
      fairLow: null,
      fairHigh: null,
      fairBear: null,
      fairBase: null,
      fairBull: null,
      sourcePeriodEnd: useCurrent ? asOf : fundamental?.date ?? null,
      fundamentalKind: useCurrent ? 'current' : fundamental ? 'annual' : null,
      aboveFair: null,
    } satisfies PriceVsEpsSeriesPoint;
  });
}

function qualityLevel(score: number): DataQualityLevel {
  if (score >= 80) return 'high';
  if (score >= 55) return 'medium';
  return 'low';
}

function buildQuality(checks: DataQualityCheck[]): DataQuality {
  let score = 100;
  for (const check of checks) {
    if (check.status === 'warn') score -= 8;
    if (check.status === 'fail') score -= 25;
  }
  score = Math.max(0, Math.min(100, Math.round(score)));
  return { score, level: qualityLevel(score), checks };
}

function scenarioFromMultiple(
  key: ScenarioKey,
  label: string,
  multiple: number | null,
  eps: number | null,
  price: number | null,
  method: ValuationScenario['method'],
  estimated: boolean,
  basis: string
): ValuationScenario {
  const fairValue = isPositive(multiple) && isPositive(eps) ? (multiple as number) * (eps as number) : null;
  return {
    key,
    label,
    multiple,
    fairValue,
    upsidePct: safeUpside(fairValue, price),
    marginOfSafetyPct: safeMargin(fairValue, price),
    method,
    estimated,
    basis,
  };
}

function pegInterpretation(value: number): string {
  if (value <= 1) {
    return 'PEG ≤ 1: el múltiplo es bajo en relación con el crecimiento, pero no demuestra por sí solo que la acción esté barata.';
  }
  if (value <= 2) {
    return 'PEG entre 1 y 2: relación moderada entre múltiplo y crecimiento; requiere contexto de calidad y riesgo.';
  }
  return 'PEG > 2: el múltiplo es alto en relación con el crecimiento mostrado.';
}

function verdictExplanation(
  verdict: PriceVsEpsVerdict,
  base: ValuationScenario,
  bear: ValuationScenario,
  quality: DataQuality,
  criteria: Required<ValuationCriteria>
): string {
  if (verdict === 'unavailable') {
    return 'No hay datos suficientes o la calidad es demasiado baja para emitir una clasificación fiable.';
  }
  const mos = base.marginOfSafetyPct;
  const mosLabel = mos == null ? 'N/A' : `${mos >= 0 ? '+' : ''}${mos.toFixed(1)}%`;
  if (verdict === 'undervalued') {
    return `El escenario base ofrece un margen de seguridad de ${mosLabel}, por encima del umbral de ${criteria.undervaluedMosPct}%, y el escenario conservador no invalida la señal.`;
  }
  if (verdict === 'overvalued') {
    return `El precio actual queda por encima del escenario base (margen de seguridad ${mosLabel}); el escenario conservador también queda por debajo del precio.`;
  }
  const qualityNote = quality.level === 'low' ? ' La confianza es baja.' : '';
  return `El precio está dentro de la banda de valoración (margen de seguridad ${mosLabel}); no hay una desviación suficiente para clasificarla como barata o cara.${qualityNote}`;
}

export function buildPriceVsEps(input: PriceVsEpsInput): PriceVsEpsModel {
  const criteria: Required<ValuationCriteria> = {
    undervaluedMosPct: input.criteria?.undervaluedMosPct ?? DEFAULT_UNDERVALUED_MOS_PCT,
    overvaluedMosPct: input.criteria?.overvaluedMosPct ?? DEFAULT_OVERVALUED_MOS_PCT,
    minQualityScore: input.criteria?.minQualityScore ?? DEFAULT_MIN_QUALITY_SCORE,
  };
  const warnings: string[] = [];
  const asOf = input.asOf || new Date().toISOString().slice(0, 10);
  const { annual: normalizedAnnual, duplicates, mixedBasis } = normalizeAnnual(input.annual);
  const ttm = normalizeTtm(input.ttm ?? []);
  const annualTable = buildAnnualTable(normalizedAnnual);

  const priceMap = new Map<string, PricePoint>();
  for (const point of input.priceSeries) {
    const date = typeof point.date === 'string' ? point.date.slice(0, 10) : '';
    if (!date || !isFiniteNumber(dayMs(date)) || !isPositive(point.close)) continue;
    if (date > asOf) continue;
    priceMap.set(date, { date, close: point.close });
  }
  const prices = Array.from(priceMap.values()).sort((a, b) => dayMs(a.date) - dayMs(b.date));

  if (prices.length === 0) {
    return {
      available: false,
      reason: 'No hay historial de precios suficiente.',
      symbol: input.symbol,
      currentPrice: null,
      epsTtm: null,
      epsForward: null,
      vps: null,
      peRatio: null,
      referencePe: null,
      peLow: null,
      peHigh: null,
      fairValue: null,
      fairLow: null,
      fairHigh: null,
      upsidePct: null,
      marginOfSafetyPct: null,
      verdict: 'unavailable',
      classificationExplanation: verdictExplanation('unavailable', emptyScenario('base', 'Base'), emptyScenario('bear', 'Bear'), emptyQuality(), criteria),
      scenarios: {
        bear: emptyScenario('bear', 'Bear Case'),
        base: emptyScenario('base', 'Base Case'),
        bull: emptyScenario('bull', 'Bull Case'),
      },
      peHistory: { fiveYear: emptyStats('5y'), tenYear: emptyStats('10y'), currentPe: null },
      growth: emptyGrowth(),
      forwardValuation: emptyForward(),
      peg: emptyPeg(),
      quality: emptyQuality(),
      series: [],
      annual: annualTable,
      meta: {
        source: 'Yahoo Finance',
        observations: 0,
        periodStart: null,
        periodEnd: null,
        warnings,
        priceBasis: 'close ajustado por splits',
        currency: input.current?.currency ?? null,
        financialCurrency: input.current?.financialCurrency ?? null,
        fiscalYearEnd: input.current?.fiscalYearEnd ?? null,
        reportingLagDays: REPORTING_LAG_DAYS,
        asOf,
        criteria,
      },
    };
  }

  const latestPrice = prices[prices.length - 1];
  const currentPrice = isPositive(input.current?.price) ? input.current.price : latestPrice.close;
  if (asOf > latestPrice.date) {
    prices.push({ date: asOf, close: currentPrice });
  } else {
    latestPrice.close = currentPrice;
  }

  const latestAnnualPositive = [...normalizedAnnual].reverse().find((point) => isPositive(point.eps)) ?? null;
  const latestAnnualAny = [...normalizedAnnual].reverse().find((point) => isFiniteNumber(point.eps)) ?? null;
  const latestTtm = [...ttm].reverse().find((point) => isFiniteNumber(point.eps)) ?? null;
  const currentEps = isFiniteNumber(input.current?.eps)
    ? input.current.eps
    : latestTtm?.eps ?? latestAnnualAny?.eps ?? null;
  const currentVps = isPositive(input.current?.revenuePerShare)
    ? input.current.revenuePerShare
    : latestAnnualPositive?.vps ?? null;
  const currentPe = isPositive(currentEps) && isPositive(currentPrice)
    ? currentPrice / currentEps
    : null;

  const series = buildValuationPoints(prices, normalizedAnnual, asOf, currentEps, currentPrice);
  const validValuationPoints: ValuationPoint[] = series
    .filter((point) => point.eps != null && point.pe != null && point.sourcePeriodEnd != null)
    .map((point) => ({
      date: point.date,
      price: point.price,
      eps: point.eps as number,
      pe: point.pe as number,
      sourcePeriodEnd: point.sourcePeriodEnd as string,
      fundamentalKind: point.fundamentalKind ?? 'annual',
    }))
    .filter((point) => point.pe >= MIN_PE && point.pe <= MAX_PE);

  const fiveYear = computePeStats(validValuationPoints, '5y', asOf);
  const tenYear = computePeStats(validValuationPoints, '10y', asOf);

  const growthSeries = annualTable.map((point) => ({ eps: point.eps }));
  const epsGrowthYoY = growthSeries.length >= 2
    ? pctChange(growthSeries[growthSeries.length - 1].eps, growthSeries[growthSeries.length - 2].eps)
    : null;
  const epsCagr3 = cagr(growthSeries, 3);
  const epsCagr5 = cagr(growthSeries, 5);
  const ttmYoY = ttm.length >= 5 && isFiniteNumber(ttm[ttm.length - 1].eps) && isFiniteNumber(ttm[ttm.length - 5].eps)
    ? pctChange(ttm[ttm.length - 1].eps as number, ttm[ttm.length - 5].eps as number)
    : null;
  const ttmVsAnnual = latestAnnualAny && isFiniteNumber(latestAnnualAny.eps) && isFiniteNumber(currentEps)
    ? pctChange(currentEps, latestAnnualAny.eps)
    : null;
  const forwardEps = isPositive(input.current?.forwardEps) ? input.current.forwardEps : null;
  const forwardGrowthPct = isFiniteNumber(input.current?.forwardGrowthPct)
    ? input.current.forwardGrowthPct
    : null;

  const growthWarning = ttmVsAnnual != null && Math.abs(ttmVsAnnual) >= 20
    ? `EPS TTM (${currentEps?.toFixed(2)}) y último EPS fiscal (${latestAnnualAny?.eps?.toFixed(2)}) difieren ${ttmVsAnnual >= 0 ? '+' : ''}${ttmVsAnnual.toFixed(1)}%; no son la misma métrica (TTM vs cierre fiscal).`
    : null;
  const growth: EpsGrowthAnalysis = {
    yoyPct: epsGrowthYoY,
    cagr3yPct: epsCagr3,
    cagr5yPct: epsCagr5,
    ttmYoYPct: ttmYoY,
    ttmVsAnnualPct: ttmVsAnnual,
    forwardGrowthPct,
    epsBasis: mixedBasis ? 'mixed' : annualTable[annualTable.length - 1]?.epsBasis ?? 'reported',
    warning: growthWarning,
  };

  const scenarioStats = fiveYear.available
    ? fiveYear
    : tenYear.available
      ? tenYear
      : null;
  const statisticsAvailable = scenarioStats != null && scenarioStats.p25 != null && scenarioStats.median != null && scenarioStats.p75 != null;

  let scenarios: Record<ScenarioKey, ValuationScenario>;
  if (statisticsAvailable && scenarioStats) {
    const estimated = !scenarioStats.complete;
    const basis = `Percentiles del P/E histórico (${scenarioStats.window === '5y' ? '5 años' : '10 años'}; ${scenarioStats.observations} observaciones).`;
    scenarios = {
      bear: scenarioFromMultiple('bear', 'Bear Case', scenarioStats.p25, currentEps, currentPrice, 'historical_percentiles', estimated, basis),
      base: scenarioFromMultiple('base', 'Base Case', scenarioStats.median, currentEps, currentPrice, 'historical_percentiles', estimated, basis),
      bull: scenarioFromMultiple('bull', 'Bull Case', scenarioStats.p75, currentEps, currentPrice, 'historical_percentiles', estimated, basis),
    };
  } else if (isPositive(currentPe)) {
    const basis = 'Sin percentiles históricos suficientes: sensibilidad sobre el P/E actual (80% / 100% / 120%). Es una estimación, no un múltiplo histórico.';
    scenarios = {
      bear: scenarioFromMultiple('bear', 'Bear Case', currentPe * 0.8, currentEps, currentPrice, 'current_multiple_sensitivity', true, basis),
      base: scenarioFromMultiple('base', 'Base Case', currentPe, currentEps, currentPrice, 'current_multiple_sensitivity', true, basis),
      bull: scenarioFromMultiple('bull', 'Bull Case', currentPe * 1.2, currentEps, currentPrice, 'current_multiple_sensitivity', true, basis),
    };
  } else {
    scenarios = {
      bear: emptyScenario('bear', 'Bear Case'),
      base: emptyScenario('base', 'Base Case'),
      bull: emptyScenario('bull', 'Bull Case'),
    };
  }

  const baseScenario = scenarios.base;
  const referencePe = baseScenario.multiple;
  const peLow = scenarios.bear.multiple;
  const peHigh = scenarios.bull.multiple;
  const fairValue = baseScenario.fairValue;
  const fairLow = scenarios.bear.fairValue;
  const fairHigh = scenarios.bull.fairValue;

  const forwardValuation: ForwardValuation = isPositive(forwardEps) && isPositive(referencePe) && isPositive(currentPrice)
    ? {
        available: true,
        eps: forwardEps,
        currentForwardPe: currentPrice / forwardEps,
        multipleUsed: referencePe,
        fairValue: forwardEps * referencePe,
        upsidePct: safeUpside(forwardEps * referencePe, currentPrice),
        marginOfSafetyPct: safeMargin(forwardEps * referencePe, currentPrice),
        method: 'forward_eps_x_reference_pe',
        reason: null,
      }
    : {
        ...emptyForward(),
        eps: forwardEps,
        currentForwardPe: isPositive(forwardEps) && isPositive(currentPrice) ? currentPrice / forwardEps : null,
        reason: !isPositive(forwardEps)
          ? 'Sin EPS forward confiable del proveedor; no se calcula un valor forward artificial.'
          : 'Sin múltiplo de referencia suficiente para aplicar al EPS forward.',
      };

  const pegGrowth = epsGrowthYoY != null && epsGrowthYoY > 0
    ? { value: epsGrowthYoY, source: 'annual_yoy' as const }
    : forwardGrowthPct != null && forwardGrowthPct > 0
      ? { value: forwardGrowthPct, source: 'forward_growth' as const }
      : null;
  const peg: PegMetric = isPositive(currentPe) && pegGrowth
    ? {
        available: true,
        value: currentPe / pegGrowth.value,
        growthPct: pegGrowth.value,
        growthSource: pegGrowth.source,
        interpretation: pegInterpretation(currentPe / pegGrowth.value),
        reason: null,
      }
    : {
        available: false,
        value: null,
        growthPct: pegGrowth?.value ?? null,
        growthSource: pegGrowth?.source ?? null,
        interpretation: null,
        reason: !isPositive(currentPe)
          ? 'P/E actual no disponible; el PEG no se puede calcular.'
          : 'Crecimiento del EPS negativo o no disponible; el PEG no se calcula para evitar una interpretación engañosa.',
      };

  const checks: DataQualityCheck[] = [];
  const positiveAnnual = normalizedAnnual.filter((point) => isPositive(point.eps));
  checks.push({
    id: 'annual_history',
    label: 'Historial de EPS anual',
    status: positiveAnnual.length >= 4 ? 'pass' : positiveAnnual.length >= 3 ? 'warn' : 'fail',
    detail: positiveAnnual.length >= 4
      ? `${positiveAnnual.length} cierres fiscales con EPS positivo.`
      : positiveAnnual.length >= 3
        ? `Solo ${positiveAnnual.length} cierres fiscales con EPS positivo; la referencia puede ser inestable.`
        : `Solo ${positiveAnnual.length} cierres fiscales con EPS positivo.`,
  });
  checks.push({
    id: 'pe_history',
    label: 'Observaciones de P/E histórico',
    status: validValuationPoints.length >= 250 ? 'pass' : validValuationPoints.length >= 60 ? 'warn' : 'fail',
    detail: `${validValuationPoints.length} observaciones diarias válidas de P/E (rango ${MIN_PE}–${MAX_PE}x).`,
  });
  checks.push({
    id: 'coverage_5y',
    label: 'Cobertura de 5 años',
    status: fiveYear.complete ? 'pass' : 'warn',
    detail: fiveYear.warning ?? `Cobertura de ${fiveYear.coverageYears.toFixed(1)} años para la ventana de 5 años.`,
  });
  checks.push({
    id: 'coverage_10y',
    label: 'Cobertura de 10 años',
    status: tenYear.available ? 'pass' : 'warn',
    detail: tenYear.warning ?? (tenYear.available
      ? `Cobertura de ${tenYear.coverageYears.toFixed(1)} años para la ventana de 10 años.`
      : 'Yahoo Finance no ofrece estados financieros de 10 años para este ticker; no se extrapola.'),
  });
  checks.push({
    id: 'ttm',
    label: 'EPS TTM',
    status: isFiniteNumber(currentEps) ? 'pass' : 'warn',
    detail: isFiniteNumber(currentEps) ? `EPS TTM ${currentEps.toFixed(2)}.` : 'EPS TTM no disponible.',
  });
  checks.push({
    id: 'forward',
    label: 'EPS forward',
    status: isPositive(forwardEps) ? 'pass' : 'warn',
    detail: isPositive(forwardEps) ? `EPS forward ${forwardEps.toFixed(2)}.` : 'Sin estimación forward confiable.',
  });
  const currency = input.current?.currency ?? null;
  const financialCurrency = input.current?.financialCurrency ?? null;
  const currencyMismatch = Boolean(currency && financialCurrency && currency !== financialCurrency);
  checks.push({
    id: 'currency',
    label: 'Moneda',
    status: currencyMismatch ? 'fail' : 'pass',
    detail: currencyMismatch
      ? `Precio en ${currency} y estados financieros en ${financialCurrency}; no se deben mezclar sin conversión.`
      : `Precio y fundamentales en ${currency || financialCurrency || 'moneda no informada'}.`,
  });
  checks.push({
    id: 'eps_basis',
    label: 'Base del EPS',
    status: mixedBasis ? 'warn' : 'pass',
    detail: mixedBasis
      ? 'Hay cierres con EPS diluido y básico mezclados; se prioriza diluido cuando existe.'
      : `EPS ${annualTable[annualTable.length - 1]?.epsBasis ?? 'reportado'}.`,
  });
  checks.push({
    id: 'annual_gaps',
    label: 'Continuidad fiscal',
    status: duplicates > 0 ? 'warn' : 'pass',
    detail: duplicates > 0
      ? `${duplicates} periodos fiscales duplicados detectados; se conserva el último.`
      : 'Sin duplicados de periodos fiscales.',
  });
  checks.push({
    id: 'price_history',
    label: 'Historial de precios',
    status: prices.length >= 500 ? 'pass' : 'warn',
    detail: `${prices.length} sesiones de precio disponibles.`,
  });
  checks.push({
    id: 'reporting_lag',
    label: 'Fecha efectiva de los fundamentales',
    status: 'warn',
    detail: `Yahoo no entrega la fecha exacta de publicación en todos los periodos; se aplica un desfase conservador de ${REPORTING_LAG_DAYS} días desde el cierre fiscal.`,
  });

  const quality = buildQuality(checks);
  for (const check of checks) {
    if (check.status !== 'pass') warnings.push(check.detail);
  }
  if (growth.warning) warnings.push(growth.warning);
  if (currencyMismatch) {
    warnings.push('Valoración bloqueada: las monedas del precio y de los estados financieros no coinciden.');
  }

  const available = Boolean(
    isPositive(currentPrice) &&
    isPositive(currentEps) &&
    baseScenario.fairValue != null &&
    !currencyMismatch
  );
  const reason = available
    ? null
    : currencyMismatch
      ? 'No se puede comparar precio y EPS en monedas distintas.'
      : !isPositive(currentEps)
        ? 'El EPS actual no es positivo; el P/E convencional no permite estimar un valor justo.'
        : !isPositive(currentPrice)
          ? 'El precio actual no está disponible.'
          : 'No hay un múltiplo de valoración suficiente para construir escenarios.';

  let verdict: PriceVsEpsVerdict = 'unavailable';
  if (available) {
    const baseMos = baseScenario.marginOfSafetyPct;
    if (quality.level === 'low' || quality.score < criteria.minQualityScore) {
      verdict = 'unavailable';
    } else if (baseMos != null && baseMos >= criteria.undervaluedMosPct && (scenarios.bull.fairValue ?? 0) > currentPrice) {
      verdict = 'undervalued';
    } else if (baseMos != null && baseMos <= criteria.overvaluedMosPct && (scenarios.bear.fairValue ?? currentPrice) < currentPrice) {
      verdict = 'overvalued';
    } else {
      verdict = 'fair';
    }
  }

  for (const point of series) {
    if (point.eps == null) continue;
    const bear = scenarios.bear.multiple != null ? point.eps * scenarios.bear.multiple : null;
    const base = scenarios.base.multiple != null ? point.eps * scenarios.base.multiple : null;
    const bull = scenarios.bull.multiple != null ? point.eps * scenarios.bull.multiple : null;
    point.fairValue = base;
    point.fairLow = bear;
    point.fairHigh = bull;
    point.fairBear = bear;
    point.fairBase = base;
    point.fairBull = bull;
    point.aboveFair = base != null ? point.price > base : null;
  }

  const sampled = sampleSeries(series, input.maxSeriesPoints ?? DEFAULT_MAX_SERIES_POINTS);
  const upsidePct = safeUpside(fairValue, currentPrice);
  const marginOfSafetyPct = safeMargin(fairValue, currentPrice);
  const classificationExplanation = verdictExplanation(verdict, baseScenario, scenarios.bear, quality, criteria);

  return {
    available,
    reason,
    symbol: input.symbol,
    currentPrice,
    epsTtm: currentEps,
    epsForward: forwardEps,
    vps: currentVps,
    peRatio: currentPe,
    referencePe,
    peLow,
    peHigh,
    fairValue,
    fairLow,
    fairHigh,
    upsidePct,
    marginOfSafetyPct,
    verdict,
    classificationExplanation,
    scenarios,
    peHistory: { fiveYear, tenYear, currentPe },
    growth,
    forwardValuation,
    peg,
    quality,
    series: sampled,
    annual: annualTable,
    meta: {
      source: 'Yahoo Finance',
      observations: validValuationPoints.length,
      periodStart: sampled[0]?.date ?? null,
      periodEnd: sampled[sampled.length - 1]?.date ?? null,
      warnings: uniqueStrings(warnings),
      priceBasis: 'close ajustado por splits',
      currency,
      financialCurrency,
      fiscalYearEnd: input.current?.fiscalYearEnd ?? null,
      reportingLagDays: REPORTING_LAG_DAYS,
      asOf,
      criteria,
    },
  };
}
