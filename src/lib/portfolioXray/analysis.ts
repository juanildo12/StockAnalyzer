import { buildThemeClusters, inferTheme, portfolioInputsFromExistingPortfolio, type ThemeRule } from './themes';
import { buildValueIdeas, type XrayValueCandidate } from './valueIdeas';
import type {
  XrayAnalysis,
  XrayComparison,
  XrayComparisonPoint,
  XrayGuideStep,
  XrayHiddenRisk,
  XrayPosition,
  XrayPositionInput,
  XrayRiskBreakdown,
  XrayRiskLevel,
  XrayValueIdea,
} from './types';

export interface XrayEnrichment {
  name?: string;
  sector?: string;
  industry?: string;
  price: number;
}

export interface XrayHistoryPoint {
  date: string;
  close: number;
}

export interface XrayCompareOptions {
  benchmark: string;
  pricesBySymbol: Record<string, number>;
  historiesBySymbol: Record<string, XrayHistoryPoint[]>;
  weightsBySymbol: Record<string, number>;
  enrichmentBySymbol?: Record<string, XrayEnrichment>;
  valueCandidates?: XrayValueCandidate[];
  rules?: ThemeRule[];
  generatedAt?: string;
  periods?: Array<{ period: string; label: string; days: number | null }>;
}

export const DEFAULT_COMPARE_PERIODS = [
  { period: '1M', label: '1 month', days: 21 },
  { period: '6M', label: '6 months', days: 126 },
  { period: 'YTD', label: 'Year to date', days: null },
  { period: '1Y', label: '1 year', days: 252 },
  { period: '3Y', label: '3 years', days: 756 },
  { period: '5Y', label: '5 years', days: 1260 },
];

export const DEFAULT_RISK_WEIGHTS: XrayRiskBreakdown = {
  concentration: 0.35,
  theme: 0.25,
  volatility: 0.2,
  overlap: 0.2,
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round(value: number, digits = 1): number {
  const f = 10 ** digits;
  return Math.round(value * f) / f;
}

function lastClose(series: XrayHistoryPoint[]): XrayHistoryPoint | null {
  if (!series.length) return null;
  return series[series.length - 1];
}

function dailyReturns(series: XrayHistoryPoint[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < series.length; i++) {
    const prev = series[i - 1].close;
    const current = series[i].close;
    if (Number.isFinite(prev) && prev > 0 && Number.isFinite(current)) out.push(current / prev - 1);
  }
  return out;
}

function annualizedVol(series: XrayHistoryPoint[]): number | null {
  const returns = dailyReturns(series).slice(-252);
  if (returns.length < 20) return null;
  const mean = returns.reduce((a, b) => a + b, 0) / returns.length;
  const variance = returns.reduce((a, b) => a + (b - mean) ** 2, 0) / (returns.length - 1);
  return Math.sqrt(variance * 252) * 100;
}

function correlation(a: XrayHistoryPoint[], b: XrayHistoryPoint[]): number | null {
  const byDate = new Map(b.map((p) => [p.date, p.close]));
  const pairs: Array<[number, number]> = [];
  for (let i = 1; i < a.length; i++) {
    const prev = a[i - 1];
    const current = a[i];
    const bPrev = byDate.get(prev.date);
    const bCurr = byDate.get(current.date);
    if (!bPrev || !bCurr || !prev.close || !current.close || !bPrev || !bCurr) continue;
    pairs.push([current.close / prev.close - 1, bCurr / bPrev - 1]);
  }
  if (pairs.length < 20) return null;
  const n = pairs.length;
  const meanA = pairs.reduce((s, p) => s + p[0], 0) / n;
  const meanB = pairs.reduce((s, p) => s + p[1], 0) / n;
  let cov = 0;
  let varA = 0;
  let varB = 0;
  for (const [x, y] of pairs) {
    cov += (x - meanA) * (y - meanB);
    varA += (x - meanA) ** 2;
    varB += (y - meanB) ** 2;
  }
  if (varA <= 0 || varB <= 0) return null;
  return cov / Math.sqrt(varA * varB);
}

function seriesWindow(series: XrayHistoryPoint[], options: XrayCompareOptions, days: number | null): XrayHistoryPoint[] {
  if (!series.length) return [];
  if (days === null) {
    const year = lastClose(series)?.date.slice(0, 4);
    const start = year ? `${year}-01-01` : '';
    return start ? series.filter((p) => p.date >= start) : series;
  }
  return series.slice(-(days + 1));
}

function comparisonForPeriod(
  options: XrayCompareOptions,
  weightsBySymbol: Record<string, number>,
  period: { period: string; label: string; days: number | null },
): XrayComparison {
  const active = Object.entries(weightsBySymbol).filter(([, weight]) => weight > 0);
  const selectedSeries = active
    .map(([symbol, weight]) => ({ symbol, weight, series: seriesWindow(options.historiesBySymbol[symbol] || [], options, period.days) }))
    .filter((s) => s.series.length >= 2);
  const spySeries = seriesWindow(options.historiesBySymbol[options.benchmark] || [], options, period.days);
  if (!selectedSeries.length || spySeries.length < 2) {
    return {
      period: period.period,
      label: period.label,
      portfolioReturnPct: null,
      spyReturnPct: null,
      differencePp: null,
      beatsSpy: null,
      points: [],
      coverage: 0,
    };
  }

  const dates = spySeries.map((p) => p.date);
  const activeWeight = selectedSeries.reduce((sum, s) => sum + s.weight, 0) || 1;
  const points: XrayComparisonPoint[] = dates.map((date, index) => {
    let portfolioValue = 0;
    let available = 0;
    for (const item of selectedSeries) {
      const point = item.series[index];
      const base = item.series[0];
      if (!point || !base || !base.close) continue;
      portfolioValue += item.weight * (point.close / base.close);
      available += item.weight;
    }
    const normalizedAvailable = available || activeWeight;
    return {
      date,
      portfolio: portfolioValue / normalizedAvailable * 100,
      spy: spySeries[0].close ? spySeries[index].close / spySeries[0].close * 100 : 100,
    };
  });

  const last = points[points.length - 1];
  const portfolioReturnPct = last.portfolio - 100;
  const spyReturnPct = last.spy - 100;
  const differencePp = portfolioReturnPct - spyReturnPct;
  return {
    period: period.period,
    label: period.label,
    portfolioReturnPct: round(portfolioReturnPct, 2),
    spyReturnPct: round(spyReturnPct, 2),
    differencePp: round(differencePp, 2),
    beatsSpy: differencePp > 0,
    points,
    coverage: round(activeWeight / activeWeight * 100, 0),
  };
}

export function buildRiskScore(
  positions: XrayPosition[],
  themes: ReturnType<typeof buildThemeClusters>,
  options: XrayCompareOptions,
  riskWeights: XrayRiskBreakdown = DEFAULT_RISK_WEIGHTS,
): { score: number; level: XrayRiskLevel; breakdown: XrayRiskBreakdown; vols: Record<string, number | null> } {
  if (positions.length === 0) {
    return { score: 0, level: 'low', breakdown: { concentration: 0, theme: 0, volatility: 0, overlap: 0 }, vols: {} };
  }

  const weights = positions.map((p) => p.weightPct / 100);
  const hhi = weights.reduce((sum, w) => sum + w * w, 0);
  const topWeight = Math.max(...weights);
  const top3 = weights.slice().sort((a, b) => b - a).slice(0, 3).reduce((a, b) => a + b, 0);
  const concentration = clamp(Math.round(hhi * 150 + top3 * 40), 0, 100);

  const themeWeights = themes.map((t) => t.weightPct / 100);
  const themeHhi = themeWeights.reduce((sum, w) => sum + w * w, 0);
  const themeTop = Math.max(...themeWeights);
  const theme = clamp(Math.round(themeHhi * 120 + themeTop * 70), 0, 100);

  const vols: Record<string, number | null> = {};
  let weightedVol = 0;
  let volWeight = 0;
  for (const position of positions) {
    const vol = annualizedVol(options.historiesBySymbol[position.symbol] || []);
    vols[position.symbol] = vol === null ? null : round(vol, 1);
    if (vol !== null) {
      weightedVol += vol * position.weightPct;
      volWeight += position.weightPct;
    }
  }
  const spyVol = annualizedVol(options.historiesBySymbol[options.benchmark] || []);
  const avgVol = volWeight > 0 ? weightedVol / volWeight : 0;
  const volMultiple = spyVol && spyVol > 0 ? avgVol / spyVol : 1;
  const volatility = clamp(Math.round((volMultiple - 0.7) / 1.8 * 100), 0, 100);

  let overlapScore = 0;
  let pairs = 0;
  for (let i = 0; i < positions.length; i++) {
    for (let j = i + 1; j < positions.length; j++) {
      const corr = correlation(options.historiesBySymbol[positions[i].symbol] || [], options.historiesBySymbol[positions[j].symbol] || []);
      if (corr === null) continue;
      overlapScore += clamp((corr - 0.25) / 0.75, 0, 1) * Math.sqrt(positions[i].weightPct * positions[j].weightPct) * 2;
      pairs++;
    }
  }
  const overlap = pairs > 0 ? clamp(Math.round(overlapScore / pairs * 100), 0, 100) : clamp(Math.round((1 - 1 / Math.max(1, positions.length)) * 60), 0, 100);

  const weighted = concentration * riskWeights.concentration + theme * riskWeights.theme + volatility * riskWeights.volatility + overlap * riskWeights.overlap;
  const diversificationBonus = positions.length >= 12 ? -6 : positions.length >= 8 ? -3 : 0;
  const score = clamp(Math.round(weighted + diversificationBonus), 0, 100);
  const level: XrayRiskLevel = score < 25 ? 'low' : score < 45 ? 'moderate' : score < 65 ? 'elevated' : score < 82 ? 'high' : 'critical';
  return {
    score,
    level,
    breakdown: {
      concentration,
      theme,
      volatility,
      overlap,
    },
    vols,
  };
}

export function buildHiddenRisks(
  positions: XrayPosition[],
  themes: ReturnType<typeof buildThemeClusters>,
  risk: ReturnType<typeof buildRiskScore>,
  options: XrayCompareOptions,
): XrayHiddenRisk[] {
  const risks: XrayHiddenRisk[] = [];
  if (!positions.length) return risks;
  const sorted = positions.slice().sort((a, b) => b.weightPct - a.weightPct);
  const top = sorted[0];
  const top3 = sorted.slice(0, 3);

  if (top.weightPct >= 25) {
    risks.push({
      id: 'single-name-concentration',
      severity: top.weightPct >= 40 ? 'high' : 'medium',
      title: `${top.symbol} alone is ${round(top.weightPct)}% of the portfolio`,
      detail: 'A single company-specific event (earnings, guidance, lawsuit, or product issue) can drive most of the portfolio result.',
    });
  }
  if (top3.reduce((sum, p) => sum + p.weightPct, 0) >= 60) {
    risks.push({
      id: 'top3-concentration',
      severity: 'medium',
      title: `Your top 3 positions are ${round(top3.reduce((sum, p) => sum + p.weightPct, 0))}% of the portfolio`,
      detail: 'The portfolio behaves more like a concentrated bet than a diversified basket.',
    });
  }
  const dominantTheme = themes[0];
  if (dominantTheme && dominantTheme.weightPct >= 35) {
    risks.push({
      id: 'theme-overlap',
      severity: dominantTheme.weightPct >= 55 ? 'high' : 'medium',
      title: `${round(dominantTheme.weightPct)}% of the portfolio depends on "${dominantTheme.theme}"`,
      detail: `These names may look different but share the same driver: ${dominantTheme.symbols.join(', ')}.`,
    });
  }
  if (positions.length <= 4) {
    risks.push({
      id: 'few-positions',
      severity: 'medium',
      title: `Only ${positions.length} positions`,
      detail: 'With a small basket, one bad outcome has an outsized effect. Diversification reduces single-name luck.',
    });
  }
  const highVol = positions.filter((p) => (risk.vols[p.symbol] || 0) > 45).sort((a, b) => b.weightPct - a.weightPct);
  if (highVol.length > 0) {
    risks.push({
      id: 'high-volatility',
      severity: highVol.reduce((sum, p) => sum + p.weightPct, 0) >= 40 ? 'high' : 'medium',
      title: `High volatility exposure: ${highVol.map((p) => p.symbol).join(', ')}`,
      detail: 'These holdings move much more than a broad market index. In a drawdown they can amplify losses.',
    });
  }
  const broadMarket = positions.filter((p) => p.theme === 'Broad market ETF').reduce((sum, p) => sum + p.weightPct, 0);
  if (broadMarket === 0 && positions.length > 0) {
    risks.push({
      id: 'no-core-diversifier',
      severity: 'low',
      title: 'No broad-market core in the portfolio',
      detail: 'A broad index ETF can be a simple diversifier compared with single stocks only.',
    });
  }
  return risks.sort((a, b) => {
    const rank = { high: 0, medium: 1, low: 2 };
    return rank[a.severity] - rank[b.severity];
  });
}

export function buildBeginnerGuide(analysis: Pick<XrayAnalysis, 'riskScore' | 'positions' | 'themes'> & { valueIdeas?: XrayValueIdea[] }): XrayGuideStep[] {
  if (analysis.positions.length === 0) {
    return [
      { title: 'Start with a goal and a time horizon', detail: 'Define when you will need the money and how much volatility you can tolerate before choosing any ticker.' },
      { title: 'Build a broad core first', detail: 'For most beginners, a low-cost broad-market ETF is simpler than trying to pick individual winners.' },
      { title: 'Add satellites deliberately', detail: 'If you want individual stocks, keep each one small enough that a 30% drop will not derail your plan.' },
      { title: 'Use recurring contributions', detail: 'Regular contributions and periodic rebalancing reduce the pressure to time the market.' },
    ];
  }
  const steps: XrayGuideStep[] = [
    {
      title: analysis.riskScore >= 65 ? 'Reduce concentration before adding new risk' : 'Keep building gradually',
      detail: analysis.riskScore >= 65
        ? 'The biggest improvement usually comes from trimming the largest single bet or theme, not finding another ticker.'
        : 'Your current structure is not extremely concentrated; keep adding gradually and review it on a schedule.',
    },
  ];
  if (analysis.themes[0] && analysis.themes[0].weightPct >= 35) {
    steps.push({
      title: `Diversify away from "${analysis.themes[0].theme}"`,
      detail: 'Look for exposure that reacts to different drivers (broad market, dividend/value, healthcare, bonds) rather than another name in the same theme.',
    });
  }
  steps.push({
    title: 'Compare with SPY honestly',
    detail: 'Beating the index over one short period can be luck. Compare over several horizons and focus on whether the extra risk was worth it.',
  });
  steps.push({
    title: 'Write an exit and rebalance rule',
    detail: 'Decide in advance when a position becomes too large and what you will do. Rules are easier to follow than emotions.',
  });
  if (analysis.valueIdeas?.length) {
    steps.push({
      title: 'Research the value ideas below, do not buy the list',
      detail: 'They are screened for valuation and portfolio fit from live fundamental data. Check each business, catalysts and risks before deciding.',
    });
  }
  return steps;
}

export function analyzePortfolioXray(
  inputs: XrayPositionInput[],
  options: XrayCompareOptions,
): XrayAnalysis {
  const cleanInputs = portfolioInputsFromExistingPortfolio(inputs);
  const positions: XrayPosition[] = [];
  const warnings: string[] = [];

  for (const item of cleanInputs) {
    const price = options.pricesBySymbol[item.symbol];
    if (!Number.isFinite(price) || price <= 0) {
      warnings.push(`No usable price for ${item.symbol}; position skipped.`);
      continue;
    }
    const info = options.enrichmentBySymbol?.[item.symbol];
    const theme = inferTheme({
      symbol: item.symbol,
      name: info?.name,
      sector: info?.sector,
      industry: info?.industry,
      notes: item.notes,
    }, options.rules);
    positions.push({
      symbol: item.symbol,
      shares: item.shares,
      price,
      value: item.shares * price,
      weightPct: 0,
      sector: info?.sector || 'Unknown',
      industry: info?.industry || 'Unknown',
      name: info?.name || item.symbol,
      theme: theme.theme,
      themeConfidence: theme.confidence,
      themeReasons: theme.reasons,
    });
  }

  const totalValue = positions.reduce((sum, p) => sum + p.value, 0);
  for (const p of positions) p.weightPct = totalValue > 0 ? p.value / totalValue * 100 : 0;
  positions.sort((a, b) => b.value - a.value);

  const themes = buildThemeClusters(positions, totalValue);
  const weightsBySymbol: Record<string, number> = {};
  for (const p of positions) weightsBySymbol[p.symbol] = p.weightPct;

  const risk = buildRiskScore(positions, themes, options);
  const hiddenRisks = buildHiddenRisks(positions, themes, risk, options);
  const periods = options.periods || DEFAULT_COMPARE_PERIODS;
  const comparisons = periods.map((p) => comparisonForPeriod(options, weightsBySymbol, p));
  const sectorWeights: Record<string, number> = {};
  for (const p of positions) sectorWeights[p.sector] = (sectorWeights[p.sector] || 0) + p.weightPct;
  const dominantThemes = themes.filter((t) => t.weightPct >= 30).slice(0, 3).map((t) => t.theme);
  const valueIdeas = buildValueIdeas(options.valueCandidates || [], {
    heldSymbols: positions.map((p) => p.symbol),
    sectorWeights,
    dominantThemes,
  });
  const beginnerGuide = buildBeginnerGuide({ riskScore: risk.score, positions, themes, valueIdeas });

  return {
    riskScore: risk.score,
    riskLevel: risk.level,
    riskBreakdown: risk.breakdown,
    positions,
    themes,
    hiddenRisks,
    comparisons,
    beginnerGuide,
    valueIdeas,
    warnings,
    generatedAt: options.generatedAt || new Date().toISOString(),
    benchmark: options.benchmark,
    methodology: {
      riskWeights: DEFAULT_RISK_WEIGHTS,
      note: 'Educational estimate based on concentration, inferred theme overlap, volatility and pairwise correlation. Not personalized investment advice.',
    },
  };
}
