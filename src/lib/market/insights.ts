// Market Insight Engine — pure analysis + pattern detection.
//
// This module is intentionally deterministic and provider-agnostic: the data
// service feeds a MarketSnapshot, and the engine derives observations, detected
// divergences and evidence-backed insights. It never fabricates data: missing
// inputs reduce confidence and are surfaced as limitations.

import type { GammaLevelsMultiResult, SkewResult } from '@/src/lib/options/gammaScreener';
import type { RatioComputation } from '@/src/lib/options/pcr';
import { buildInsightContent, type InsightContent } from './insightContent';

export type InsightThemeId =
  | 'index-divergence'
  | 'breadth-divergence'
  | 'small-cap-risk'
  | 'sector-rotation'
  | 'volatility-divergence'
  | 'options-positioning'
  | 'trend-breakout'
  | 'momentum-divergence'
  | 'credit-risk'
  | 'sentiment-divergence';

export type InsightDimension =
  | 'breadth'
  | 'sectors'
  | 'volatility'
  | 'options'
  | 'price-action'
  | 'risk-regime'
  | 'sentiment';

export type SectorGroup = 'growth' | 'cyclical' | 'defensive';

export type DataQualityLabel = 'good' | 'partial' | 'limited';

export interface Bar {
  date: string;
  open: number | null;
  high: number | null;
  low: number | null;
  close: number;
  volume: number | null;
}

export interface BarSeries {
  symbol: string;
  name: string;
  group?: SectorGroup;
  bars: Bar[];
}

export interface QuoteLite {
  symbol: string;
  name?: string | null;
  price?: number | null;
  changePct?: number | null;
  previousClose?: number | null;
  volume?: number | null;
  avgVolume?: number | null;
  high52w?: number | null;
  low52w?: number | null;
  marketState?: string | null;
}

export interface OptionsSnapshot {
  symbol: string;
  spot: number;
  pcrVolume: RatioComputation;
  pcrOi: RatioComputation;
  gamma: GammaLevelsMultiResult;
  skew: SkewResult;
  realizedVol20: number | null;
  asOf: string;
  expirations: string[];
}

export interface PulseContext {
  score: number | null;
  zone: string | null;
  pUp5d: number | null;
  baselinePUp: number | null;
  edgePp: number | null;
}

export interface MarketSnapshot {
  asOf: string;
  series: Record<string, BarSeries>;
  sectors: BarSeries[];
  quotes: QuoteLite[];
  options: OptionsSnapshot | null;
  pulse: PulseContext | null;
  notes: string[];
  warnings: string[];
}

export interface SectorPerf {
  symbol: string;
  name: string;
  group: SectorGroup;
  ret1d: number | null;
  ret5d: number | null;
  ret20d: number | null;
}

export interface InsightContext {
  asOf: string;
  spy1d: number | null;
  qqq1d: number | null;
  iwm1d: number | null;
  rsp1d: number | null;
  spy5d: number | null;
  qqq5d: number | null;
  iwm5d: number | null;
  rsp5d: number | null;
  spy20d: number | null;
  qqq20d: number | null;
  iwm20d: number | null;
  rsp20d: number | null;
  spyClose: number | null;
  qqqClose: number | null;
  iwmClose: number | null;
  rspClose: number | null;
  vix: number | null;
  vixChange1d: number | null;
  vix3m: number | null;
  vixTerm: number | null;
  vixPercentile: number | null;
  realizedVol20: number | null;
  atmIv: number | null;
  sectors: SectorPerf[];
  topSectors: SectorPerf[];
  bottomSectors: SectorPerf[];
  sectorSpread: number | null;
  sectorDispersion: number | null;
  growthSpread: number | null;
  cyclicalSpread: number | null;
  advancers: number | null;
  decliners: number | null;
  breadthPct: number | null;
  breadthSample: number | null;
  spyAbove20: boolean | null;
  spyAbove50: boolean | null;
  new20dHigh: boolean;
  new20dLow: boolean;
  failedBreakout: boolean;
  failedBreakdown: boolean;
  prior20dHigh: number | null;
  prior20dLow: number | null;
  volumeRatio: number | null;
  rsi: number | null;
  rsiDivergence: 'bearish' | 'bullish' | null;
  rsiDivergencePoints: number | null;
  pcrVolume: number | null;
  pcrOi: number | null;
  netGex: number | null;
  gammaFlip: number | null;
  callWall: number | null;
  putWall: number | null;
  gammaRegime: string | null;
  spotVsFlipPct: number | null;
  hyg1d: number | null;
  ief1d: number | null;
  tlt1d: number | null;
  gld1d: number | null;
  creditSpread: number | null;
  pulseScore: number | null;
  pulseZone: string | null;
  pulseEdgePp: number | null;
  spyDate: string | null;
  optionsDate: string | null;
}

export interface InsightEvidence {
  label: string;
  value: string;
  detail?: string;
  source: string;
  asOf: string | null;
}

export interface InsightVersion {
  id: 'institutional' | 'provocative' | 'educational';
  label: string;
  text: string;
}

export interface MarketInsight {
  id: string;
  theme: InsightThemeId;
  dimension: InsightDimension;
  title: string;
  headline: string;
  observation: string;
  interpretation: string;
  takeaway: string;
  cta: string;
  xPost: string;
  versions: InsightVersion[];
  evidence: InsightEvidence[];
  confidence: 'high' | 'medium' | 'low';
  confidenceScore: number;
  significance: number;
  limitations: string[];
  instruments: string[];
  asOf: string;
  source: string;
  dataQuality: DataQualityLabel;
}

export interface MarketObservation {
  id: string;
  dimension: InsightDimension;
  label: string;
  value: string;
  detail?: string;
  source: string;
  asOf: string | null;
  quality: 'good' | 'partial' | 'unavailable';
}

export interface MarketAnalysis {
  asOf: string;
  generatedAt: string;
  regime: 'risk-on' | 'risk-off' | 'mixed' | 'unknown';
  dataQuality: number;
  dataQualityLabel: DataQualityLabel;
  observations: MarketObservation[];
  insights: MarketInsight[];
  topInsightId: string | null;
  notes: string[];
  warnings: string[];
  limitations: string[];
  sources: string[];
}

export interface AnalyzeOptions {
  seed?: number;
  maxInsights?: number;
}

export const SECTOR_META: Record<string, { name: string; group: SectorGroup }> = {
  XLK: { name: 'Technology', group: 'growth' },
  XLC: { name: 'Communication Services', group: 'growth' },
  XLY: { name: 'Consumer Discretionary', group: 'growth' },
  XLF: { name: 'Financials', group: 'cyclical' },
  XLI: { name: 'Industrials', group: 'cyclical' },
  XLB: { name: 'Materials', group: 'cyclical' },
  XLE: { name: 'Energy', group: 'cyclical' },
  XLV: { name: 'Health Care', group: 'defensive' },
  XLP: { name: 'Consumer Staples', group: 'defensive' },
  XLU: { name: 'Utilities', group: 'defensive' },
  XLRE: { name: 'Real Estate', group: 'defensive' },
};

export const BREADTH_SAMPLE = [
  'AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'META', 'TSLA', 'AVGO', 'BRK-B',
  'JPM', 'V', 'UNH', 'XOM', 'JNJ', 'WMT', 'MA', 'PG', 'HD', 'CVX', 'MRK',
  'ABBV', 'KO', 'PEP', 'COST', 'ADBE', 'CRM', 'NFLX', 'AMD', 'INTC', 'CSCO',
];

export const GLOBAL_LIMITATIONS = [
  'Relative performance is not confirmed capital flow data.',
  'Options open interest alone does not reveal dealer positioning; gamma exposure is an estimate.',
  'Breadth uses a fixed sample of liquid large caps, not the full market.',
  'Yahoo Finance data may be delayed and can contain gaps.',
  'This is market analysis, not investment advice.',
];

const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const round = (n: number, digits = 1) => {
  const f = 10 ** digits;
  return Math.round(n * f) / f;
};

function fmtPct(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return 'N/A';
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}%`;
}

function fmtNum(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return 'N/A';
  return value.toFixed(digits);
}

function fmtCompact(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return 'N/A';
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(1)}K`;
  return value.toFixed(0);
}

function seriesOf(snapshot: MarketSnapshot, symbol: string): BarSeries | null {
  return snapshot.series[symbol] || snapshot.series[symbol.toUpperCase()] || null;
}

function closesOf(series: BarSeries | null): number[] {
  if (!series) return [];
  return series.bars.map(b => b.close).filter(n => Number.isFinite(n) && n > 0);
}

function barsOf(series: BarSeries | null): Bar[] {
  return series ? series.bars.filter(b => Number.isFinite(b.close) && b.close > 0) : [];
}

function retPct(closes: number[], days: number): number | null {
  if (closes.length < days + 1) return null;
  const past = closes[closes.length - 1 - days];
  const now = closes[closes.length - 1];
  if (!(past > 0) || !(now > 0)) return null;
  return ((now - past) / past) * 100;
}

function smaValue(values: number[], period: number): number | null {
  if (values.length < period) return null;
  const slice = values.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / period;
}

function rsiSeries(values: number[], period = 14): (number | null)[] {
  const out: (number | null)[] = new Array(values.length).fill(null);
  if (values.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const diff = values[i] - values[i - 1];
    if (diff >= 0) gain += diff;
    else loss -= diff;
  }
  let avgGain = gain / period;
  let avgLoss = loss / period;
  out[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < values.length; i++) {
    const diff = values[i] - values[i - 1];
    const g = diff > 0 ? diff : 0;
    const l = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + g) / period;
    avgLoss = (avgLoss * (period - 1) + l) / period;
    out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

function realizedVol(closes: number[], period = 20): number | null {
  if (closes.length < period + 1) return null;
  const slice = closes.slice(-(period + 1));
  const rets: number[] = [];
  for (let i = 1; i < slice.length; i++) {
    if (!(slice[i - 1] > 0) || !(slice[i] > 0)) continue;
    rets.push(Math.log(slice[i] / slice[i - 1]));
  }
  if (rets.length < 5) return null;
  const mean = rets.reduce((a, b) => a + b, 0) / rets.length;
  const variance = rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length - 1);
  return Math.sqrt(variance) * Math.sqrt(252);
}

function percentileRank(values: number[], value: number | null): number | null {
  if (value == null || !Number.isFinite(value)) return null;
  const valid = values.filter(n => Number.isFinite(n));
  if (valid.length < 20) return null;
  const below = valid.filter(n => n <= value).length;
  return (below / valid.length) * 100;
}

function avg(values: Array<number | null>): number | null {
  const valid = values.filter((n): n is number => n != null && Number.isFinite(n));
  if (valid.length === 0) return null;
  return valid.reduce((a, b) => a + b, 0) / valid.length;
}

function sectorPerf(series: BarSeries): SectorPerf {
  const meta = SECTOR_META[series.symbol] || { name: series.name || series.symbol, group: 'cyclical' as SectorGroup };
  const closes = closesOf(series);
  return {
    symbol: series.symbol,
    name: meta.name,
    group: meta.group,
    ret1d: retPct(closes, 1),
    ret5d: retPct(closes, 5),
    ret20d: retPct(closes, 20),
  };
}

function groupAvg(sectors: SectorPerf[], group: SectorGroup, key: 'ret1d' | 'ret5d'): number | null {
  return avg(sectors.filter(s => s.group === group).map(s => s[key]));
}

function buildContext(snapshot: MarketSnapshot): InsightContext {
  const spy = seriesOf(snapshot, 'SPY');
  const qqq = seriesOf(snapshot, 'QQQ');
  const iwm = seriesOf(snapshot, 'IWM');
  const rsp = seriesOf(snapshot, 'RSP');
  const vix = seriesOf(snapshot, '^VIX');
  const vix3m = seriesOf(snapshot, '^VIX3M');
  const hyg = seriesOf(snapshot, 'HYG');
  const ief = seriesOf(snapshot, 'IEF');
  const tlt = seriesOf(snapshot, 'TLT');
  const gld = seriesOf(snapshot, 'GLD');

  const spyCloses = closesOf(spy);
  const qqqCloses = closesOf(qqq);
  const iwmCloses = closesOf(iwm);
  const rspCloses = closesOf(rsp);
  const vixCloses = closesOf(vix);
  const vix3mCloses = closesOf(vix3m);
  const spyBars = barsOf(spy);
  const lastSpyBar = spyBars[spyBars.length - 1] || null;
  const priorBars = spyBars.slice(-21, -1);
  const prior20dHigh = priorBars.length >= 10
    ? Math.max(...priorBars.map(b => (b.high != null ? b.high : b.close)))
    : null;
  const prior20dLow = priorBars.length >= 10
    ? Math.min(...priorBars.map(b => (b.low != null ? b.low : b.close)))
    : null;
  const todayHigh = lastSpyBar?.high ?? null;
  const todayLow = lastSpyBar?.low ?? null;
  const todayClose = lastSpyBar?.close ?? null;
  const new20dHigh = !!(todayHigh != null && prior20dHigh != null && todayHigh > prior20dHigh);
  const new20dLow = !!(todayLow != null && prior20dLow != null && todayLow < prior20dLow);
  const failedBreakout = !!(new20dHigh && todayClose != null && prior20dHigh != null && todayClose < prior20dHigh);
  const failedBreakdown = !!(new20dLow && todayClose != null && prior20dLow != null && todayClose > prior20dLow);

  const volumes = spyBars.slice(-21, -1).map(b => b.volume).filter((n): n is number => n != null && n > 0);
  const avgVol = volumes.length ? volumes.reduce((a, b) => a + b, 0) / volumes.length : null;
  const volumeRatio = lastSpyBar?.volume != null && avgVol && avgVol > 0
    ? lastSpyBar.volume / avgVol
    : null;

  const rsiValues = rsiSeries(spyCloses, 14);
  const rsi = rsiValues.length ? rsiValues[rsiValues.length - 1] : null;
  let rsiDivergence: 'bearish' | 'bullish' | null = null;
  let rsiDivergencePoints: number | null = null;
  if (spyBars.length >= 40) {
    const recent = spyBars.slice(-20);
    let extremeIdx = -1;
    let extreme = new20dHigh ? -Infinity : Infinity;
    if (new20dHigh) {
      for (let i = 0; i < recent.length - 1; i++) {
        const h = recent[i].high ?? recent[i].close;
        if (h > extreme) { extreme = h; extremeIdx = spyBars.length - 20 + i; }
      }
    } else if (new20dLow) {
      for (let i = 0; i < recent.length - 1; i++) {
        const l = recent[i].low ?? recent[i].close;
        if (l < extreme) { extreme = l; extremeIdx = spyBars.length - 20 + i; }
      }
    }
    if (extremeIdx >= 0) {
      const priorRsi = rsiValues[extremeIdx];
      if (priorRsi != null && rsi != null) {
        const diff = rsi - priorRsi;
        if (new20dHigh && diff <= -3) {
          rsiDivergence = 'bearish';
          rsiDivergencePoints = Math.abs(diff);
        } else if (new20dLow && diff >= 3) {
          rsiDivergence = 'bullish';
          rsiDivergencePoints = Math.abs(diff);
        }
      }
    }
  }

  const sectors = snapshot.sectors.map(sectorPerf).filter(s => s.ret1d != null || s.ret5d != null);
  const by1d = sectors.filter(s => s.ret1d != null).sort((a, b) => (b.ret1d ?? 0) - (a.ret1d ?? 0));
  const topSectors = by1d.slice(0, 3);
  const bottomSectors = by1d.slice(-3).reverse();
  const sectorSpread = topSectors[0]?.ret1d != null && bottomSectors[0]?.ret1d != null
    ? (topSectors[0].ret1d as number) - (bottomSectors[0].ret1d as number)
    : null;
  const sectorDispersion = sectors.length >= 5
    ? Math.sqrt(avg(sectors.map(s => (s.ret1d != null ? (s.ret1d - (avg(sectors.map(x => x.ret1d)) ?? 0)) ** 2 : null))) ?? 0)
    : null;
  const growthAvg = groupAvg(sectors, 'growth', 'ret1d');
  const defensiveAvg = groupAvg(sectors, 'defensive', 'ret1d');
  const cyclicalAvg = groupAvg(sectors, 'cyclical', 'ret1d');

  const quotes = snapshot.quotes.filter(q => q.symbol && q.changePct != null && Number.isFinite(q.changePct));
  const advancers = quotes.length ? quotes.filter(q => (q.changePct as number) > 0).length : null;
  const decliners = quotes.length ? quotes.filter(q => (q.changePct as number) < 0).length : null;
  const breadthPct = advancers != null && decliners != null && advancers + decliners > 0
    ? (advancers / (advancers + decliners)) * 100
    : null;

  const vixLast = vixCloses.length ? vixCloses[vixCloses.length - 1] : null;
  const vixPrev = vixCloses.length > 1 ? vixCloses[vixCloses.length - 2] : null;
  const vix3mLast = vix3mCloses.length ? vix3mCloses[vix3mCloses.length - 1] : null;
  const vixChange1d = vixLast != null && vixPrev != null && vixPrev > 0
    ? ((vixLast - vixPrev) / vixPrev) * 100
    : null;
  const vixTerm = vixLast != null && vix3mLast != null && vix3mLast > 0 ? vixLast / vix3mLast : null;
  const vixPercentile = percentileRank(vixCloses.slice(-252), vixLast);

  const lastDate = (s: BarSeries | null) => {
    const bars = barsOf(s);
    return bars.length ? bars[bars.length - 1].date : null;
  };

  const options = snapshot.options;
  const netGex = options ? options.gamma.totalNetGex : null;
  const gammaFlip = options ? options.gamma.gammaFlip : null;
  const callWall = options ? options.gamma.callWall : null;
  const putWall = options ? options.gamma.putWall : null;
  const gammaRegime = options ? options.gamma.regime : null;
  const spotVsFlipPct = options && options.gamma.spotVsFlipPct != null ? options.gamma.spotVsFlipPct : null;

  return {
    asOf: snapshot.asOf,
    spy1d: retPct(spyCloses, 1),
    qqq1d: retPct(qqqCloses, 1),
    iwm1d: retPct(iwmCloses, 1),
    rsp1d: retPct(rspCloses, 1),
    spy5d: retPct(spyCloses, 5),
    qqq5d: retPct(qqqCloses, 5),
    iwm5d: retPct(iwmCloses, 5),
    rsp5d: retPct(rspCloses, 5),
    spy20d: retPct(spyCloses, 20),
    qqq20d: retPct(qqqCloses, 20),
    iwm20d: retPct(iwmCloses, 20),
    rsp20d: retPct(rspCloses, 20),
    spyClose: spyCloses.length ? spyCloses[spyCloses.length - 1] : null,
    qqqClose: qqqCloses.length ? qqqCloses[qqqCloses.length - 1] : null,
    iwmClose: iwmCloses.length ? iwmCloses[iwmCloses.length - 1] : null,
    rspClose: rspCloses.length ? rspCloses[rspCloses.length - 1] : null,
    vix: vixLast,
    vixChange1d,
    vix3m: vix3mLast,
    vixTerm,
    vixPercentile,
    realizedVol20: realizedVol(spyCloses, 20),
    atmIv: options?.skew.atmIv ?? null,
    sectors,
    topSectors,
    bottomSectors,
    sectorSpread,
    sectorDispersion,
    growthSpread: growthAvg != null && defensiveAvg != null ? growthAvg - defensiveAvg : null,
    cyclicalSpread: cyclicalAvg != null && defensiveAvg != null ? cyclicalAvg - defensiveAvg : null,
    advancers,
    decliners,
    breadthPct,
    breadthSample: quotes.length || null,
    spyAbove20: spyCloses.length >= 20 && smaValue(spyCloses, 20) != null
      ? (spyCloses[spyCloses.length - 1] > (smaValue(spyCloses, 20) as number))
      : null,
    spyAbove50: spyCloses.length >= 50 && smaValue(spyCloses, 50) != null
      ? (spyCloses[spyCloses.length - 1] > (smaValue(spyCloses, 50) as number))
      : null,
    new20dHigh,
    new20dLow,
    failedBreakout,
    failedBreakdown,
    prior20dHigh,
    prior20dLow,
    volumeRatio,
    rsi,
    rsiDivergence,
    rsiDivergencePoints,
    pcrVolume: options?.pcrVolume.ratio ?? null,
    pcrOi: options?.pcrOi.ratio ?? null,
    netGex,
    gammaFlip,
    callWall,
    putWall,
    gammaRegime,
    spotVsFlipPct,
    hyg1d: retPct(closesOf(hyg), 1),
    ief1d: retPct(closesOf(ief), 1),
    tlt1d: retPct(closesOf(tlt), 1),
    gld1d: retPct(closesOf(gld), 1),
    creditSpread: retPct(closesOf(hyg), 1) != null && retPct(closesOf(ief), 1) != null
      ? (retPct(closesOf(hyg), 1) as number) - (retPct(closesOf(ief), 1) as number)
      : null,
    pulseScore: snapshot.pulse?.score ?? null,
    pulseZone: snapshot.pulse?.zone ?? null,
    pulseEdgePp: snapshot.pulse?.edgePp ?? null,
    spyDate: lastDate(spy),
    optionsDate: options?.asOf ?? null,
  };
}

interface DetectedInsight {
  theme: InsightThemeId;
  dimension: InsightDimension;
  title: string;
  significance: number;
  evidence: InsightEvidence[];
  instruments: string[];
  limitations: string[];
}

function ev(label: string, value: string, source: string, asOf: string | null, detail?: string): InsightEvidence {
  return { label, value, source, asOf, detail };
}

function detectIndexDivergence(ctx: InsightContext): DetectedInsight | null {
  if (ctx.spy1d == null || ctx.qqq1d == null) return null;
  const gap = ctx.qqq1d - ctx.spy1d;
  if (Math.abs(gap) < 0.5) return null;
  const significance = clamp(56 + Math.abs(gap) * 18 + (ctx.spy1d < 0 ? 4 : 0), 0, 96);
  return {
    theme: 'index-divergence',
    dimension: 'breadth',
    title: gap < 0 ? 'Growth-led decline' : 'Growth-led advance',
    significance,
    evidence: [
      ev('S&P 500', fmtPct(ctx.spy1d), 'Yahoo Finance', ctx.spyDate, `5d ${fmtPct(ctx.spy5d)}`),
      ev('Nasdaq 100', fmtPct(ctx.qqq1d), 'Yahoo Finance', ctx.spyDate, `5d ${fmtPct(ctx.qqq5d)}`),
      ev('Russell 2000', fmtPct(ctx.iwm1d), 'Yahoo Finance', ctx.spyDate, `5d ${fmtPct(ctx.iwm5d)}`),
      ev('Equal-weight S&P', fmtPct(ctx.rsp1d), 'Yahoo Finance', ctx.spyDate, `5d ${fmtPct(ctx.rsp5d)}`),
    ],
    instruments: ['SPY', 'QQQ', 'IWM', 'RSP'],
    limitations: ['Index performance alone does not explain market participation; see breadth evidence.'],
  };
}

function detectBreadthDivergence(ctx: InsightContext): DetectedInsight | null {
  if (ctx.spy1d == null) return null;
  const rspGap = ctx.rsp1d != null ? ctx.spy1d - ctx.rsp1d : null;
  const breadthSkew = ctx.breadthPct != null ? Math.abs(ctx.breadthPct - 50) : 0;
  const priceBreadthDivergence = ctx.breadthPct != null
    && ((ctx.spy1d > 0 && ctx.breadthPct < 40) || (ctx.spy1d < 0 && ctx.breadthPct > 60));
  const indexBreadthDivergence = rspGap != null && Math.abs(rspGap) >= 0.4;
  if (!indexBreadthDivergence && !priceBreadthDivergence) return null;
  const significance = clamp(
    54 + (rspGap != null ? Math.abs(rspGap) * 22 : 0) + breadthSkew * 0.45 + (priceBreadthDivergence ? 6 : 0),
    0,
    95,
  );
  return {
    theme: 'breadth-divergence',
    dimension: 'breadth',
    title: 'Breadth divergence',
    significance,
    evidence: [
      ev('S&P 500', fmtPct(ctx.spy1d), 'Yahoo Finance', ctx.spyDate),
      ev('Equal-weight S&P', fmtPct(ctx.rsp1d), 'Yahoo Finance', ctx.spyDate, `gap ${fmtPct(ctx.spy1d - (ctx.rsp1d ?? ctx.spy1d))}`),
      ev('Advancers / decliners', `${ctx.advancers ?? 'N/A'} / ${ctx.decliners ?? 'N/A'}`, 'Yahoo Finance sample', ctx.spyDate, `${ctx.breadthPct != null ? ctx.breadthPct.toFixed(0) : 'N/A'}% advancing`),
      ev('Breadth sample', `${ctx.breadthSample ?? 0} liquid large caps`, 'Yahoo Finance', ctx.spyDate),
    ],
    instruments: ['SPY', 'RSP', 'BREADTH_SAMPLE'],
    limitations: ['Breadth sample is a fixed basket of liquid large caps, not the full market.'],
  };
}

function detectSmallCapRisk(ctx: InsightContext): DetectedInsight | null {
  if (ctx.spy1d == null || ctx.iwm1d == null) return null;
  const gap = ctx.iwm1d - ctx.spy1d;
  if (Math.abs(gap) < 0.5) return null;
  const significance = clamp(52 + Math.abs(gap) * 18, 0, 94);
  return {
    theme: 'small-cap-risk',
    dimension: 'risk-regime',
    title: gap < 0 ? 'Small caps lagged' : 'Small caps led',
    significance,
    evidence: [
      ev('S&P 500', fmtPct(ctx.spy1d), 'Yahoo Finance', ctx.spyDate),
      ev('Russell 2000', fmtPct(ctx.iwm1d), 'Yahoo Finance', ctx.spyDate, `gap ${fmtPct(gap)}`),
      ev('Russell 2000 5d', fmtPct(ctx.iwm5d), 'Yahoo Finance', ctx.spyDate),
      ev('S&P 500 5d', fmtPct(ctx.spy5d), 'Yahoo Finance', ctx.spyDate),
    ],
    instruments: ['SPY', 'IWM'],
    limitations: ['Small caps are more sensitive to liquidity and credit; relative performance is not a flow measure.'],
  };
}

function detectSectorRotation(ctx: InsightContext): DetectedInsight | null {
  if (ctx.topSectors.length === 0 || ctx.bottomSectors.length === 0) return null;
  const spread = ctx.sectorSpread;
  const groupSpread = Math.max(
    ctx.growthSpread != null ? Math.abs(ctx.growthSpread) : 0,
    ctx.cyclicalSpread != null ? Math.abs(ctx.cyclicalSpread) : 0,
  );
  if ((spread == null || spread < 1.0) && groupSpread < 0.8) return null;
  const dispersion = ctx.sectorDispersion ?? 0;
  const significance = clamp(52 + (spread ?? 0) * 12 + groupSpread * 10 + dispersion * 4, 0, 95);
  return {
    theme: 'sector-rotation',
    dimension: 'sectors',
    title: 'Sector rotation',
    significance,
    evidence: [
      ...ctx.topSectors.map(s => ev(`${s.name} (leader)`, fmtPct(s.ret1d), 'Yahoo Finance', ctx.spyDate, `5d ${fmtPct(s.ret5d)}`)),
      ...ctx.bottomSectors.map(s => ev(`${s.name} (laggard)`, fmtPct(s.ret1d), 'Yahoo Finance', ctx.spyDate, `5d ${fmtPct(s.ret5d)}`)),
      ev('Growth vs defensive', fmtPct(ctx.growthSpread), 'Computed', ctx.spyDate),
      ev('Cyclical vs defensive', fmtPct(ctx.cyclicalSpread), 'Computed', ctx.spyDate),
    ],
    instruments: ctx.sectors.map(s => s.symbol),
    limitations: ['Relative sector performance is not confirmed capital flow data; it shows leadership, not fund flows.'],
  };
}

function detectVolatilityDivergence(ctx: InsightContext): DetectedInsight | null {
  if (ctx.spy1d == null || ctx.vix == null) return null;
  const vixChange = ctx.vixChange1d ?? 0;
  const marketDownNoVix = ctx.spy1d <= -0.5 && vixChange < 1.5;
  const marketUpVixRising = ctx.spy1d >= 0.5 && vixChange > 3;
  const invertedCurve = ctx.vixTerm != null && ctx.vixTerm > 1.05;
  const ivBelowRv = ctx.atmIv != null && ctx.realizedVol20 != null && ctx.atmIv < ctx.realizedVol20 * 0.9;
  if (!marketDownNoVix && !marketUpVixRising && !invertedCurve && !ivBelowRv) return null;
  const significance = clamp(
    55 + Math.abs(vixChange) * 0.8 + (invertedCurve ? 12 : 0) + (ivBelowRv ? 8 : 0),
    0,
    94,
  );
  return {
    theme: 'volatility-divergence',
    dimension: 'volatility',
    title: 'Volatility divergence',
    significance,
    evidence: [
      ev('S&P 500', fmtPct(ctx.spy1d), 'Yahoo Finance', ctx.spyDate),
      ev('VIX', fmtNum(ctx.vix, 2), 'Yahoo Finance', ctx.spyDate, `${fmtPct(vixChange)} 1d`),
      ev('VIX / VIX3M', fmtNum(ctx.vixTerm, 2), 'Yahoo Finance', ctx.spyDate, ctx.vixTerm != null && ctx.vixTerm > 1 ? 'backwardation' : 'contango'),
      ev('Realized vol 20d', ctx.realizedVol20 != null ? `${(ctx.realizedVol20 * 100).toFixed(1)}%` : 'N/A', 'Computed', ctx.spyDate),
      ev('ATM implied vol', ctx.atmIv != null ? `${(ctx.atmIv * 100).toFixed(1)}%` : 'N/A', 'SPY options chain', ctx.optionsDate),
    ],
    instruments: ['SPY', '^VIX', '^VIX3M'],
    limitations: ['VIX is implied volatility, not a direct measure of positioning or capital flows.'],
  };
}

function detectOptionsPositioning(ctx: InsightContext): DetectedInsight | null {
  if (ctx.pcrVolume == null && ctx.netGex == null) return null;
  const pcrExtreme = ctx.pcrVolume != null && (ctx.pcrVolume > 1.15 || ctx.pcrVolume < 0.7);
  const gammaSignal = ctx.gammaRegime === 'negative' || ctx.gammaRegime === 'positive';
  const nearLevel = ctx.spotVsFlipPct != null && Math.abs(ctx.spotVsFlipPct) < 1.5;
  if (!pcrExtreme && !gammaSignal && !nearLevel) return null;
  const significance = clamp(
    48 + (ctx.pcrVolume != null ? Math.abs(ctx.pcrVolume - 1) * 25 : 0) + (ctx.gammaRegime === 'negative' ? 10 : 5) + (nearLevel ? 5 : 0),
    0,
    92,
  );
  return {
    theme: 'options-positioning',
    dimension: 'options',
    title: 'Options positioning',
    significance,
    evidence: [
      ev('Put/call volume', fmtNum(ctx.pcrVolume, 2), 'SPY options chain', ctx.optionsDate),
      ev('Put/call OI', fmtNum(ctx.pcrOi, 2), 'SPY options chain', ctx.optionsDate),
      ev('Net GEX', fmtCompact(ctx.netGex), 'Estimated from OI', ctx.optionsDate, ctx.gammaRegime || 'unknown regime'),
      ev('Gamma flip', fmtNum(ctx.gammaFlip, 2), 'Estimated from OI', ctx.optionsDate),
      ev('Call / put walls', `${fmtNum(ctx.callWall, 2)} / ${fmtNum(ctx.putWall, 2)}`, 'Estimated from OI', ctx.optionsDate),
    ],
    instruments: ['SPY', 'SPY options'],
    limitations: [
      'GEX is estimated from open interest and assumed dealer positioning; it is not observed dealer inventory.',
      'Open interest alone does not reveal dealer positioning or directional intent.',
      'Options data may be delayed.',
    ],
  };
}

function detectTrendBreakout(ctx: InsightContext): DetectedInsight | null {
  if (ctx.spyClose == null || ctx.prior20dHigh == null) return null;
  if (!ctx.new20dHigh && !ctx.new20dLow && !ctx.failedBreakout && !ctx.failedBreakdown) return null;
  const volumeConfirmation = ctx.volumeRatio != null && ctx.volumeRatio >= 1.2;
  const significance = clamp(58 + (ctx.failedBreakout || ctx.failedBreakdown ? 8 : 5) + (volumeConfirmation ? 5 : 0), 0, 92);
  return {
    theme: 'trend-breakout',
    dimension: 'price-action',
    title: ctx.failedBreakout ? 'Failed breakout' : ctx.failedBreakdown ? 'Failed breakdown' : ctx.new20dHigh ? '20-day breakout' : '20-day breakdown',
    significance,
    evidence: [
      ev('SPY close', fmtNum(ctx.spyClose, 2), 'Yahoo Finance', ctx.spyDate),
      ev('20-day high', fmtNum(ctx.prior20dHigh, 2), 'Computed', ctx.spyDate),
      ev('20-day low', fmtNum(ctx.prior20dLow, 2), 'Computed', ctx.spyDate),
      ev('Volume / 20d avg', ctx.volumeRatio != null ? `${ctx.volumeRatio.toFixed(2)}x` : 'N/A', 'Yahoo Finance', ctx.spyDate),
      ev('RSI 14', fmtNum(ctx.rsi, 1), 'Computed', ctx.spyDate),
    ],
    instruments: ['SPY'],
    limitations: ['One session is not confirmation; a breakout or breakdown needs follow-through.'],
  };
}

function detectMomentumDivergence(ctx: InsightContext): DetectedInsight | null {
  if (!ctx.rsiDivergence) return null;
  const significance = clamp(52 + (ctx.rsiDivergencePoints ?? 0) * 2.5, 0, 90);
  return {
    theme: 'momentum-divergence',
    dimension: 'price-action',
    title: ctx.rsiDivergence === 'bearish' ? 'Bearish momentum divergence' : 'Bullish momentum divergence',
    significance,
    evidence: [
      ev('SPY close', fmtNum(ctx.spyClose, 2), 'Yahoo Finance', ctx.spyDate),
      ev('RSI 14', fmtNum(ctx.rsi, 1), 'Computed', ctx.spyDate),
      ev('Divergence', `${ctx.rsiDivergencePoints != null ? ctx.rsiDivergencePoints.toFixed(1) : 'N/A'} RSI points`, 'Computed', ctx.spyDate),
      ev('20-day high / low', `${fmtNum(ctx.prior20dHigh, 2)} / ${fmtNum(ctx.prior20dLow, 2)}`, 'Computed', ctx.spyDate),
    ],
    instruments: ['SPY'],
    limitations: ['Momentum divergence is a warning, not a standalone reversal signal.'],
  };
}

function detectCreditRisk(ctx: InsightContext): DetectedInsight | null {
  if (ctx.creditSpread == null || Math.abs(ctx.creditSpread) < 0.5) return null;
  const significance = clamp(50 + Math.abs(ctx.creditSpread) * 15, 0, 90);
  return {
    theme: 'credit-risk',
    dimension: 'risk-regime',
    title: ctx.creditSpread < 0 ? 'Credit risk appetite weakened' : 'Credit risk appetite improved',
    significance,
    evidence: [
      ev('High yield (HYG)', fmtPct(ctx.hyg1d), 'Yahoo Finance', ctx.spyDate),
      ev('Treasuries (IEF)', fmtPct(ctx.ief1d), 'Yahoo Finance', ctx.spyDate),
      ev('Long duration (TLT)', fmtPct(ctx.tlt1d), 'Yahoo Finance', ctx.spyDate),
      ev('Gold (GLD)', fmtPct(ctx.gld1d), 'Yahoo Finance', ctx.spyDate),
      ev('HYG - IEF', fmtPct(ctx.creditSpread), 'Computed', ctx.spyDate),
    ],
    instruments: ['HYG', 'IEF', 'TLT', 'GLD'],
    limitations: ['Credit and duration moves provide context; they do not prove equity flows.'],
  };
}

function detectSentimentDivergence(ctx: InsightContext): DetectedInsight | null {
  if (ctx.pulseScore == null || ctx.spy1d == null) return null;
  const priceUpPulseLow = ctx.spy1d > 0.3 && ctx.pulseScore < 40;
  const priceDownPulseHigh = ctx.spy1d < -0.3 && ctx.pulseScore > 60;
  if (!priceUpPulseLow && !priceDownPulseHigh) return null;
  const significance = clamp(48 + Math.abs(ctx.pulseScore - 50) * 0.6, 0, 86);
  return {
    theme: 'sentiment-divergence',
    dimension: 'sentiment',
    title: 'Price vs sentiment divergence',
    significance,
    evidence: [
      ev('S&P 500', fmtPct(ctx.spy1d), 'Yahoo Finance', ctx.spyDate),
      ev('Market Pulse', `${Math.round(ctx.pulseScore)}/100`, 'Stock Analyzer', ctx.spyDate, ctx.pulseZone || undefined),
      ev('Pulse 5d edge', ctx.pulseEdgePp != null ? `${ctx.pulseEdgePp > 0 ? '+' : ''}${ctx.pulseEdgePp.toFixed(1)} pp` : 'N/A', 'Stock Analyzer', ctx.spyDate),
    ],
    instruments: ['SPY', 'MARKET_PULSE'],
    limitations: ['Market Pulse is a context score, not a trading signal.'],
  };
}

const DETECTORS = [
  detectIndexDivergence,
  detectBreadthDivergence,
  detectSmallCapRisk,
  detectSectorRotation,
  detectVolatilityDivergence,
  detectOptionsPositioning,
  detectTrendBreakout,
  detectMomentumDivergence,
  detectCreditRisk,
  detectSentimentDivergence,
];

function dataQualityLabel(score: number): DataQualityLabel {
  if (score >= 70) return 'good';
  if (score >= 45) return 'partial';
  return 'limited';
}

function computeDataQuality(snapshot: MarketSnapshot, ctx: InsightContext): number {
  let q = 100;
  if (ctx.spy1d == null) q -= 25;
  if (ctx.qqq1d == null) q -= 10;
  if (ctx.iwm1d == null) q -= 10;
  if (ctx.rsp1d == null) q -= 10;
  if (ctx.vix == null) q -= 12;
  if (snapshot.sectors.length < 5) q -= 15;
  else if (snapshot.sectors.length < 9) q -= 8;
  if (snapshot.quotes.filter(qt => qt.changePct != null).length < 10) q -= 10;
  if (!snapshot.options) q -= 10;
  if (!snapshot.pulse) q -= 5;
  return clamp(q, 0, 100);
}

function computeRegime(ctx: InsightContext): 'risk-on' | 'risk-off' | 'mixed' | 'unknown' {
  if (ctx.spy1d == null) return 'unknown';
  let score = ctx.spy1d > 0 ? 1 : -1;
  if (ctx.iwm1d != null) score += ctx.iwm1d > ctx.spy1d ? 1 : -1;
  if (ctx.breadthPct != null) score += ctx.breadthPct >= 55 ? 1 : ctx.breadthPct < 45 ? -1 : 0;
  if (ctx.vixChange1d != null) score += ctx.vixChange1d < 0 ? 0.5 : -0.5;
  if (ctx.creditSpread != null) score += ctx.creditSpread > 0 ? 0.5 : -0.5;
  if (score >= 2) return 'risk-on';
  if (score <= -2) return 'risk-off';
  return 'mixed';
}

function confidenceFor(significance: number, quality: number, evidenceCount: number): 'high' | 'medium' | 'low' {
  if (significance >= 75 && quality >= 65 && evidenceCount >= 3) return 'high';
  if (significance >= 55 && quality >= 45) return 'medium';
  return 'low';
}

function buildObservations(ctx: InsightContext): MarketObservation[] {
  const obs: MarketObservation[] = [];
  const push = (
    id: string,
    dimension: InsightDimension,
    label: string,
    value: string,
    source: string,
    asOf: string | null,
    detail?: string,
    quality: MarketObservation['quality'] = value === 'N/A' ? 'unavailable' : 'good',
  ) => obs.push({ id, dimension, label, value, source, asOf, detail, quality });

  push('spy', 'breadth', 'S&P 500', fmtPct(ctx.spy1d), 'Yahoo Finance', ctx.spyDate, `5d ${fmtPct(ctx.spy5d)} · 20d ${fmtPct(ctx.spy20d)}`);
  push('qqq', 'breadth', 'Nasdaq 100', fmtPct(ctx.qqq1d), 'Yahoo Finance', ctx.spyDate, `5d ${fmtPct(ctx.qqq5d)}`);
  push('iwm', 'risk-regime', 'Russell 2000', fmtPct(ctx.iwm1d), 'Yahoo Finance', ctx.spyDate, `5d ${fmtPct(ctx.iwm5d)}`);
  push('rsp', 'breadth', 'Equal-weight S&P', fmtPct(ctx.rsp1d), 'Yahoo Finance', ctx.spyDate, `5d ${fmtPct(ctx.rsp5d)}`);
  push('breadth', 'breadth', 'Advancers / decliners', `${ctx.advancers ?? 'N/A'} / ${ctx.decliners ?? 'N/A'}`, 'Yahoo Finance sample', ctx.spyDate, `${ctx.breadthPct != null ? ctx.breadthPct.toFixed(0) : 'N/A'}% advancing · n=${ctx.breadthSample ?? 0}`, ctx.breadthPct == null ? 'unavailable' : 'partial');
  push('vix', 'volatility', 'VIX', fmtNum(ctx.vix, 2), 'Yahoo Finance', ctx.spyDate, `${fmtPct(ctx.vixChange1d)} 1d · percentile ${ctx.vixPercentile != null ? ctx.vixPercentile.toFixed(0) : 'N/A'}`);
  push('vix-term', 'volatility', 'VIX / VIX3M', fmtNum(ctx.vixTerm, 2), 'Yahoo Finance', ctx.spyDate, ctx.vixTerm != null && ctx.vixTerm > 1 ? 'backwardation' : 'contango');
  push('rv-iv', 'volatility', 'Realized vs implied', `${ctx.realizedVol20 != null ? (ctx.realizedVol20 * 100).toFixed(1) : 'N/A'}% vs ${ctx.atmIv != null ? (ctx.atmIv * 100).toFixed(1) : 'N/A'}%`, 'Computed + SPY chain', ctx.optionsDate ?? ctx.spyDate, 'SPY 20d realized vs ATM implied');
  push('pcr', 'options', 'Put/call volume', fmtNum(ctx.pcrVolume, 2), 'SPY options chain', ctx.optionsDate, `OI ${fmtNum(ctx.pcrOi, 2)}`);
  push('gex', 'options', 'Net GEX', fmtCompact(ctx.netGex), 'Estimated from OI', ctx.optionsDate, `${ctx.gammaRegime || 'unknown'} · flip ${fmtNum(ctx.gammaFlip, 2)}`);
  push('walls', 'options', 'Call / put walls', `${fmtNum(ctx.callWall, 2)} / ${fmtNum(ctx.putWall, 2)}`, 'Estimated from OI', ctx.optionsDate);
  push('rsi', 'price-action', 'RSI 14', fmtNum(ctx.rsi, 1), 'Computed', ctx.spyDate, ctx.rsiDivergence ? `${ctx.rsiDivergence} divergence` : 'no divergence');
  push('range', 'price-action', '20-day range', `${fmtNum(ctx.prior20dLow, 2)} – ${fmtNum(ctx.prior20dHigh, 2)}`, 'Computed', ctx.spyDate, ctx.failedBreakout ? 'failed breakout' : ctx.failedBreakdown ? 'failed breakdown' : ctx.new20dHigh ? 'broke higher' : ctx.new20dLow ? 'broke lower' : 'inside range');
  push('credit', 'risk-regime', 'Credit vs Treasuries', fmtPct(ctx.creditSpread), 'Computed', ctx.spyDate, `HYG ${fmtPct(ctx.hyg1d)} · IEF ${fmtPct(ctx.ief1d)} · TLT ${fmtPct(ctx.tlt1d)} · GLD ${fmtPct(ctx.gld1d)}`);
  push('pulse', 'sentiment', 'Market Pulse', ctx.pulseScore != null ? `${Math.round(ctx.pulseScore)}/100` : 'N/A', 'Stock Analyzer', ctx.spyDate, ctx.pulseZone || '');
  if (ctx.topSectors.length > 0) {
    push('sectors-top', 'sectors', 'Sector leaders', ctx.topSectors.map(s => `${s.name} ${fmtPct(s.ret1d)}`).join(' · '), 'Yahoo Finance', ctx.spyDate, '1d relative performance');
  }
  if (ctx.bottomSectors.length > 0) {
    push('sectors-bottom', 'sectors', 'Sector laggards', ctx.bottomSectors.map(s => `${s.name} ${fmtPct(s.ret1d)}`).join(' · '), 'Yahoo Finance', ctx.spyDate, '1d relative performance');
  }
  return obs;
}

export function analyzeMarket(snapshot: MarketSnapshot, options: AnalyzeOptions = {}): MarketAnalysis {
  const seed = options.seed ?? Date.now();
  const maxInsights = options.maxInsights ?? 8;
  const ctx = buildContext(snapshot);
  const quality = computeDataQuality(snapshot, ctx);
  const qualityLabel = dataQualityLabel(quality);

  const detected = DETECTORS
    .map(fn => fn(ctx))
    .filter((d): d is DetectedInsight => d != null)
    .sort((a, b) => b.significance - a.significance);

  const unique: DetectedInsight[] = [];
  const seen = new Set<InsightThemeId>();
  for (const d of detected) {
    if (seen.has(d.theme)) continue;
    seen.add(d.theme);
    unique.push(d);
    if (unique.length >= maxInsights) break;
  }

  const insights: MarketInsight[] = unique.map((d, index) => {
    const content: InsightContent = buildInsightContent(d.theme, ctx, seed + index * 7919);
    const confidence = confidenceFor(d.significance, quality, d.evidence.length);
    const confidenceScore = clamp(
      Math.round(d.significance * 0.6 + quality * 0.4 + (confidence === 'high' ? 6 : confidence === 'medium' ? 2 : -4)),
      0,
      100,
    );
    return {
      id: `${d.theme}-${index}`,
      theme: d.theme,
      dimension: d.dimension,
      title: d.title,
      headline: content.headline,
      observation: content.observation,
      interpretation: content.interpretation,
      takeaway: content.takeaway,
      cta: content.cta,
      xPost: content.xPost,
      versions: [
        { id: 'institutional', label: 'Institucional / analítico', text: content.versions.institutional },
        { id: 'provocative', label: 'Provocativo', text: content.versions.provocative },
        { id: 'educational', label: 'Educativo', text: content.versions.educational },
      ],
      evidence: d.evidence,
      confidence,
      confidenceScore,
      significance: Math.round(d.significance),
      limitations: Array.from(new Set([...d.limitations, ...GLOBAL_LIMITATIONS])),
      instruments: d.instruments,
      asOf: ctx.asOf,
      source: 'Yahoo Finance + SPY options chain + Market Pulse',
      dataQuality: qualityLabel,
    };
  });

  const notes = [
    ...snapshot.notes,
    ...(insights.length === 0 ? ['No se detectaron divergencias suficientemente significativas con los datos disponibles.'] : []),
  ];
  const warnings = [...snapshot.warnings];
  if (quality < 50) warnings.push('Cobertura de datos limitada: interpreta las señales con cautela.');

  return {
    asOf: snapshot.asOf,
    generatedAt: new Date().toISOString(),
    regime: computeRegime(ctx),
    dataQuality: Math.round(quality),
    dataQualityLabel: qualityLabel,
    observations: buildObservations(ctx),
    insights,
    topInsightId: insights[0]?.id ?? null,
    notes,
    warnings,
    limitations: GLOBAL_LIMITATIONS,
    sources: [
      'Yahoo Finance (índices, sectores, volatilidad, crédito)',
      'Yahoo options chain (SPY)',
      'Stock Analyzer Market Pulse',
    ],
  };
}
