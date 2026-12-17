import type { XrayPositionInput, XrayThemeCluster } from './types';

export interface ThemeRule {
  theme: string;
  keywords: string[];
  symbols?: string[];
}

export const DEFAULT_THEME_RULES: ThemeRule[] = [
  {
    theme: 'Artificial intelligence',
    symbols: ['NVDA', 'AMD', 'TSM', 'MSFT', 'GOOGL', 'GOOG', 'AMZN', 'META', 'AVGO', 'SMCI', 'PLTR', 'ORCL', 'CRM', 'NOW'],
    keywords: ['artificial intelligence', 'ai ', ' ai', 'nvidia', 'gpu', 'semiconductor', 'cloud', 'data center', 'machine learning', 'inference', 'software'],
  },
  {
    theme: 'Semiconductors',
    symbols: ['NVDA', 'AMD', 'TSM', 'AVGO', 'INTC', 'MU', 'QCOM', 'TXN', 'AMAT', 'LRCX', 'KLAC', 'ASML', 'ARM'],
    keywords: ['semiconductor', 'chip', 'foundry', 'wafer', 'gpu', 'memory'],
  },
  {
    theme: 'Cloud & software',
    symbols: ['MSFT', 'AMZN', 'GOOGL', 'GOOG', 'CRM', 'NOW', 'ORCL', 'ADBE', 'SNOW', 'DDOG', 'NET', 'PANW', 'CRWD'],
    keywords: ['cloud', 'software', 'saas', 'cyber', 'data platform'],
  },
  {
    theme: 'Electric vehicles & energy transition',
    symbols: ['TSLA', 'F', 'GM', 'RIVN', 'LCID', 'BYDDY', 'ENPH', 'SEDG', 'FSLR', 'PLUG'],
    keywords: ['electric vehicle', 'ev ', ' ev', 'battery', 'solar', 'renewable', 'energy transition', 'lithium'],
  },
  {
    theme: 'Big tech / consumer internet',
    symbols: ['AAPL', 'MSFT', 'GOOGL', 'GOOG', 'AMZN', 'META', 'NFLX'],
    keywords: ['internet', 'advertising', 'consumer platform', 'social media', 'streaming'],
  },
  {
    theme: 'Financials',
    symbols: ['JPM', 'BAC', 'WFC', 'GS', 'MS', 'V', 'MA', 'AXP', 'BLK', 'SCHW'],
    keywords: ['bank', 'insurance', 'payments', 'financial services', 'capital markets'],
  },
  {
    theme: 'Healthcare & biotech',
    symbols: ['JNJ', 'UNH', 'LLY', 'PFE', 'MRK', 'ABBV', 'AMGN', 'GILD', 'REGN', 'VRTX'],
    keywords: ['pharma', 'biotech', 'healthcare', 'medical', 'drug', 'therapeutics'],
  },
  {
    theme: 'Broad market ETF',
    symbols: ['SPY', 'VOO', 'IVV', 'VTI', 'QQQ', 'DIA', 'IWM', 'RSP'],
    keywords: ['index fund', 'total market', 's&p 500', 'nasdaq 100', 'broad market'],
  },
  {
    theme: 'Dividend / value',
    symbols: ['SCHD', 'VYM', 'DVY', 'HDV', 'KO', 'PG', 'WMT', 'JNJ', 'XOM', 'CVX'],
    keywords: ['dividend', 'value', 'high yield', 'consumer staples'],
  },
  {
    theme: 'Energy & commodities',
    symbols: ['XOM', 'CVX', 'COP', 'SLB', 'GLD', 'SLV', 'USO', 'DBC'],
    keywords: ['oil', 'gas', 'energy', 'gold', 'silver', 'commodity'],
  },
  {
    theme: 'Real estate',
    symbols: ['VNQ', 'REAX', 'AMT', 'PLD', 'EQIX', 'DLR'],
    keywords: ['real estate', 'reit', 'property'],
  },
  {
    theme: 'Treasuries / rates',
    symbols: ['TLT', 'IEF', 'SHY', 'SHV', 'BND', 'AGG'],
    keywords: ['treasury', 'bond', 'fixed income', 'rates'],
  },
];

export interface ThemeInference {
  theme: string;
  confidence: 'high' | 'medium' | 'low';
  reasons: string[];
}

function norm(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9. ]+/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Infiere la "apuesta" dominante de una posición a partir de símbolo, nombre,
 * sector, industria y notas del usuario. No inventa datos externos: solo
 * clasifica la información disponible.
 */
export function inferTheme(input: {
  symbol: string;
  name?: string;
  sector?: string;
  industry?: string;
  notes?: string;
}, rules: ThemeRule[] = DEFAULT_THEME_RULES): ThemeInference {
  const symbol = input.symbol.toUpperCase();
  const haystack = norm([input.name, input.sector, input.industry, input.notes].filter(Boolean).join(' '));
  const scored = rules.map((rule) => {
    let score = 0;
    const reasons: string[] = [];
    if (rule.symbols?.some((s) => s.toUpperCase() === symbol)) {
      score += 3;
      reasons.push(`known ${symbol} exposure`);
    }
    for (const kw of rule.keywords) {
      if (haystack.includes(norm(kw))) {
        score += 2;
        reasons.push(`matched "${kw}"`);
      }
    }
    return { rule, score, reasons };
  }).filter((r) => r.score > 0).sort((a, b) => b.score - a.score);

  if (scored.length === 0) {
    const sector = input.sector && input.sector !== 'Unknown' ? input.sector : 'Diversified / unclassified';
    return { theme: sector, confidence: 'low', reasons: ['no thematic rule matched; used sector fallback'] };
  }

  const best = scored[0];
  const runnerUp = scored[1];
  const tie = runnerUp && runnerUp.score === best.score;
  return {
    theme: best.rule.theme,
    confidence: tie ? 'low' : best.score >= 3 ? 'high' : 'medium',
    reasons: tie
      ? [...best.reasons, `possible overlap with ${runnerUp.rule.theme}`]
      : best.reasons.slice(0, 3),
  };
}

export function buildThemeClusters(positions: Array<{ symbol: string; value: number; theme: string }>, totalValue: number): XrayThemeCluster[] {
  const groups = new Map<string, { value: number; symbols: string[] }>();
  for (const position of positions) {
    if (!Number.isFinite(position.value) || position.value <= 0) continue;
    const group = groups.get(position.theme) || { value: 0, symbols: [] };
    group.value += position.value;
    group.symbols.push(position.symbol);
    groups.set(position.theme, group);
  }
  return Array.from(groups.entries())
    .map(([theme, group]) => ({
      theme,
      value: group.value,
      weightPct: totalValue > 0 ? (group.value / totalValue) * 100 : 0,
      symbols: group.symbols,
    }))
    .sort((a, b) => b.weightPct - a.weightPct);
}

export function portfolioInputsFromExistingPortfolio(items: XrayPositionInput[]): XrayPositionInput[] {
  return items
    .filter((item) => item && typeof item.symbol === 'string' && Number.isFinite(item.shares) && item.shares > 0)
    .map((item) => ({
      symbol: item.symbol.toUpperCase(),
      shares: item.shares,
      purchasePrice: item.purchasePrice,
      purchaseDate: item.purchaseDate,
      notes: item.notes,
    }));
}
