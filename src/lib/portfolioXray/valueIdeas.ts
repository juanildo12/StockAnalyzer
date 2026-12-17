import { inferTheme } from './themes';
import type { XrayValueIdea } from './types';

export interface XrayValueCandidate {
  symbol: string;
  name?: string;
  sector?: string;
  industry?: string;
  price: number;
  marketCap: number;
  trailingPe?: number | null;
  priceToBook?: number | null;
  dividendYield?: number | null;
  returnOnEquity?: number | null;
  debtToEquity?: number | null;
  freeCashflow?: number | null;
  fiftyTwoWeekHigh?: number | null;
}

export interface XrayValueIdeaOptions {
  heldSymbols: string[];
  sectorWeights: Record<string, number>;
  dominantThemes: string[];
  max?: number;
}

export const VALUE_IDEA_UNIVERSE = [
  'BRK-B', 'JPM', 'BAC', 'WFC', 'C', 'USB', 'PNC', 'TFC',
  'VZ', 'T', 'IBM', 'CSCO', 'INTC', 'KO', 'PEP', 'PG',
  'KMB', 'CL', 'XOM', 'CVX', 'COP', 'SLB', 'PFE', 'MRK',
  'ABBV', 'BMY', 'CVS', 'WMT', 'TGT', 'HD', 'LOW', 'MCD',
  'CAT', 'GE', 'RTX', 'LMT', 'SO', 'DUK', 'EXC', 'MO',
];

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function round(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function normalizePe(value: number | null | undefined): number | null {
  if (!isNumber(value) || value <= 0 || value > 40) return null;
  return round(value, 1);
}

function normalizePb(value: number | null | undefined): number | null {
  if (!isNumber(value) || value <= 0.05 || value > 20) return null;
  return round(value, 2);
}

function normalizeDividend(value: number | null | undefined): number | null {
  if (!isNumber(value) || value < 0 || value > 0.2) return null;
  return round(value * 100, 2);
}

function normalizeRoe(value: number | null | undefined): number | null {
  if (!isNumber(value) || value < -1 || value > 2) return null;
  return round((value > 1 ? value / 100 : value) * 100, 1);
}

function normalizeDebt(value: number | null | undefined): number | null {
  if (!isNumber(value) || value < 0 || value > 1000) return null;
  return round(value > 5 ? value / 100 : value, 2);
}

function normalizeFcfYield(candidate: XrayValueCandidate): number | null {
  if (!isNumber(candidate.freeCashflow) || !isNumber(candidate.marketCap) || candidate.marketCap <= 0) return null;
  const value = candidate.freeCashflow / candidate.marketCap * 100;
  if (value < -20 || value > 30) return null;
  return round(value, 1);
}

function normalizeDiscount(candidate: XrayValueCandidate): number | null {
  if (!isNumber(candidate.price) || !isNumber(candidate.fiftyTwoWeekHigh) || candidate.fiftyTwoWeekHigh <= 0) return null;
  return round((candidate.price / candidate.fiftyTwoWeekHigh - 1) * 100, 1);
}

function scoreCandidate(candidate: XrayValueCandidate, options: XrayValueIdeaOptions): XrayValueIdea | null {
  const symbol = candidate.symbol?.toUpperCase();
  if (!symbol || !isNumber(candidate.price) || candidate.price <= 0) return null;

  const pe = normalizePe(candidate.trailingPe);
  const pb = normalizePb(candidate.priceToBook);
  const dividend = normalizeDividend(candidate.dividendYield);
  const roe = normalizeRoe(candidate.returnOnEquity);
  const debt = normalizeDebt(candidate.debtToEquity);
  const fcfYield = normalizeFcfYield(candidate);
  const discount = normalizeDiscount(candidate);
  if (pe === null && pb === null && (dividend === null || dividend === 0)) return null;

  const reasons: string[] = [];
  const caveats: string[] = [];
  let score = 45;

  if (pe !== null) {
    if (pe <= 8) { score += 25; reasons.push(`P/E ${pe} is very low`); }
    else if (pe <= 12) { score += 20; reasons.push(`P/E ${pe} is attractive`); }
    else if (pe <= 16) { score += 15; reasons.push(`P/E ${pe} is reasonable`); }
    else if (pe <= 20) { score += 10; reasons.push(`P/E ${pe} is below growth-style multiples`); }
    else if (pe <= 25) score += 4;
    else { score -= 12; caveats.push(`P/E ${pe} is high for a value idea`); }
  } else {
    score -= 5;
    caveats.push('No reliable trailing P/E');
  }

  if (pb !== null) {
    if (pb < 1) { score += 15; reasons.push(`P/B ${pb} is below book value`); }
    else if (pb < 1.5) { score += 11; reasons.push(`P/B ${pb} is low`); }
    else if (pb < 2.5) { score += 6; reasons.push(`P/B ${pb} is moderate`); }
    else if (pb < 4) score += 1;
    else { score -= 8; caveats.push(`P/B ${pb} is elevated`); }
  } else {
    score -= 3;
    caveats.push('No reliable price-to-book');
  }

  if (dividend !== null) {
    if (dividend >= 5) { score += 12; reasons.push(`Dividend yield ${dividend}%`); if (dividend > 10) caveats.push('Very high yield may not be sustainable'); }
    else if (dividend >= 3) { score += 9; reasons.push(`Dividend yield ${dividend}%`); }
    else if (dividend >= 2) { score += 6; reasons.push(`Dividend yield ${dividend}%`); }
    else if (dividend >= 1) score += 3;
  }

  if (roe !== null) {
    if (roe >= 20) { score += 10; reasons.push(`ROE ${roe}%`); }
    else if (roe >= 15) { score += 8; reasons.push(`ROE ${roe}%`); }
    else if (roe >= 10) score += 5;
    else if (roe < 0) { score -= 10; caveats.push(`ROE ${roe}% is negative`); }
  } else score -= 2;

  if (fcfYield !== null) {
    if (fcfYield >= 6) { score += 10; reasons.push(`FCF yield ${fcfYield}%`); }
    else if (fcfYield >= 3) { score += 7; reasons.push(`FCF yield ${fcfYield}%`); }
    else if (fcfYield > 0) score += 3;
    else { score -= 6; caveats.push(`FCF yield ${fcfYield}% is negative`); }
  } else score -= 2;

  if (debt !== null) {
    if (debt < 0.3) { score += 7; reasons.push('Low debt'); }
    else if (debt < 0.6) score += 5;
    else if (debt < 1) score += 2;
    else if (debt > 2) { score -= 8; caveats.push(`Debt/equity ${debt} is high`); }
    else if (debt > 3) caveats.push(`Debt/equity ${debt} is high`);
  }

  if (discount !== null) {
    if (discount >= 25) { score += 6; reasons.push(`${Math.abs(discount)}% below its 52-week high`); }
    else if (discount >= 15) score += 4;
    else if (discount >= 7) score += 2;
    else if (discount < -5) caveats.push('Trading above its 52-week high');
  }

  if (isNumber(candidate.marketCap)) {
    if (candidate.marketCap >= 100_000_000_000) score += 3;
    else if (candidate.marketCap >= 10_000_000_000) score += 2;
  }

  const sector = candidate.sector && candidate.sector !== 'Unknown' ? candidate.sector : 'Unclassified';
  const inference = inferTheme({
    symbol,
    name: candidate.name,
    sector: candidate.sector,
    industry: candidate.industry,
  });
  const sectorWeight = options.sectorWeights[sector] || 0;
  if (sectorWeight >= 30) {
    score -= 10;
    caveats.push(`Your portfolio is already ${round(sectorWeight)}% ${sector}`);
  } else if (sectorWeight === 0) {
    score += 6;
    reasons.push(`Adds ${sector} exposure you do not have`);
  } else if (sectorWeight < 10) {
    score += 3;
    reasons.push(`Adds underweight ${sector} exposure`);
  }
  if (options.dominantThemes.includes(inference.theme)) {
    score -= 8;
    caveats.push(`Overlaps your dominant "${inference.theme}" bet`);
  } else {
    score += 3;
    reasons.push(`Different driver: ${inference.theme}`);
  }

  const finalScore = Math.max(0, Math.min(100, Math.round(score)));
  if (finalScore < 50) return null;
  const verdict = finalScore >= 75 ? 'strong' : finalScore >= 62 ? 'consider' : 'watch';

  return {
    symbol,
    name: candidate.name || symbol,
    sector,
    theme: inference.theme,
    score: finalScore,
    verdict,
    reasons: reasons.slice(0, 4),
    caveats: caveats.slice(0, 3),
    metrics: {
      peRatio: pe,
      priceToBook: pb,
      dividendYieldPct: dividend,
      roePct: roe,
      fcfYieldPct: fcfYield,
      discountFromHighPct: discount,
      debtToEquity: debt,
    },
  };
}

export function buildValueIdeas(
  candidates: XrayValueCandidate[],
  options: XrayValueIdeaOptions,
): XrayValueIdea[] {
  const held = new Set(options.heldSymbols.map((symbol) => String(symbol).toUpperCase()));
  const max = Math.max(1, Math.min(5, options.max || 3));
  const scored = candidates
    .filter((candidate) => !held.has(String(candidate.symbol).toUpperCase()))
    .map((candidate) => scoreCandidate(candidate, options))
    .filter((idea): idea is XrayValueIdea => idea !== null)
    .sort((a, b) => b.score - a.score || a.symbol.localeCompare(b.symbol));

  const selected: XrayValueIdea[] = [];
  const sectorCounts: Record<string, number> = {};
  const themeCounts: Record<string, number> = {};
  for (const idea of scored) {
    if ((sectorCounts[idea.sector] || 0) >= 2) continue;
    if ((themeCounts[idea.theme] || 0) >= 2) continue;
    selected.push(idea);
    sectorCounts[idea.sector] = (sectorCounts[idea.sector] || 0) + 1;
    themeCounts[idea.theme] = (themeCounts[idea.theme] || 0) + 1;
    if (selected.length >= max) break;
  }
  return selected;
}
