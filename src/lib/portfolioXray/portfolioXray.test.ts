import { describe, expect, it } from 'vitest';
import { analyzePortfolioXray, DEFAULT_RISK_WEIGHTS } from './analysis';
import { buildThemeClusters, inferTheme, portfolioInputsFromExistingPortfolio } from './themes';
import type { XrayHistoryPoint } from './analysis';

function series(symbol: string, start: number, drift = 0.05): XrayHistoryPoint[] {
  const points: XrayHistoryPoint[] = [];
  for (let i = 0; i < 300; i++) {
    const date = new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10);
    const wave = Math.sin(i / 7 + (symbol === 'SPY' ? 0 : 2)) * (symbol === 'SPY' ? 0.004 : 0.02);
    points.push({ date, close: start * (1 + drift * i / 300 + wave) });
  }
  return points;
}

const baseOptions = {
  benchmark: 'SPY',
  pricesBySymbol: { SPY: 500, NVDA: 120, MSFT: 420, JPM: 200, TLT: 90 },
  historiesBySymbol: {
    SPY: series('SPY', 450),
    NVDA: series('NVDA', 90),
    MSFT: series('MSFT', 350),
    JPM: series('JPM', 180),
    TLT: series('TLT', 100, -0.02),
  },
  weightsBySymbol: {},
  enrichmentBySymbol: {
    NVDA: { name: 'NVIDIA', sector: 'Technology', industry: 'Semiconductors', price: 120 },
    MSFT: { name: 'Microsoft', sector: 'Technology', industry: 'Software', price: 420 },
    JPM: { name: 'JPMorgan Chase', sector: 'Financial Services', industry: 'Banks', price: 200 },
    TLT: { name: 'iShares 20+ Year Treasury Bond ETF', sector: 'Fixed Income', industry: 'Treasuries', price: 90 },
  },
  generatedAt: '2026-01-01T00:00:00.000Z',
  periods: [
    { period: '1Y', label: '1 year', days: 252 },
  ],
};

describe('portfolio xray — temas', () => {
  it('infiere IA y semiconductores desde símbolo e industria', () => {
    const result = inferTheme({ symbol: 'NVDA', name: 'NVIDIA', sector: 'Technology', industry: 'Semiconductors' });
    expect(result.theme).toBe('Artificial intelligence');
    expect(result.confidence).toBe('high');
    expect(result.reasons.join(' ')).toContain('known NVDA');
  });

  it('usa sector como fallback cuando no hay regla', () => {
    const result = inferTheme({ symbol: 'XYZ', name: 'XYZ Corp', sector: 'Utilities', industry: 'Electric' });
    expect(result.theme).toBe('Utilities');
    expect(result.confidence).toBe('low');
  });

  it('agrupa valor por tema y calcula porcentaje', () => {
    const clusters = buildThemeClusters([
      { symbol: 'NVDA', value: 300, theme: 'Artificial intelligence' },
      { symbol: 'MSFT', value: 100, theme: 'Artificial intelligence' },
      { symbol: 'JPM', value: 100, theme: 'Financials' },
    ], 500);
    expect(clusters[0].theme).toBe('Artificial intelligence');
    expect(clusters[0].weightPct).toBe(80);
    expect(clusters[0].symbols).toEqual(['NVDA', 'MSFT']);
  });

  it('normaliza posiciones del portafolio existente', () => {
    const result = portfolioInputsFromExistingPortfolio([
      { symbol: 'nvda', shares: 2, purchasePrice: 100 },
      { symbol: 'BAD', shares: 0, purchasePrice: 10 },
    ]);
    expect(result).toEqual([{ symbol: 'NVDA', shares: 2, purchasePrice: 100, purchaseDate: undefined, notes: undefined }]);
  });
});

describe('portfolio xray — análisis', () => {
  it('marca una apuesta única y score alto', () => {
    const result = analyzePortfolioXray([
      { symbol: 'NVDA', shares: 10 },
      { symbol: 'MSFT', shares: 1 },
    ], baseOptions);
    expect(result.riskScore).toBeGreaterThan(50);
    expect(result.positions[0].symbol).toBe('NVDA');
    expect(result.positions[0].weightPct).toBeGreaterThan(70);
    expect(result.hiddenRisks.some((r) => r.id === 'single-name-concentration')).toBe(true);
    expect(result.hiddenRisks.some((r) => r.id === 'theme-overlap')).toBe(true);
  });

  it('reduce riesgo al diversificar temas y añadir índice amplio', () => {
    const concentrated = analyzePortfolioXray([
      { symbol: 'NVDA', shares: 10 },
      { symbol: 'MSFT', shares: 3 },
    ], baseOptions);
    const diversified = analyzePortfolioXray([
      { symbol: 'NVDA', shares: 2 },
      { symbol: 'MSFT', shares: 1 },
      { symbol: 'JPM', shares: 2 },
      { symbol: 'TLT', shares: 5 },
      { symbol: 'SPY', shares: 1 },
    ], baseOptions);
    expect(diversified.riskScore).toBeLessThan(concentrated.riskScore);
    expect(diversified.hiddenRisks.some((r) => r.id === 'theme-overlap')).toBe(false);
  });

  it('compara contra SPY en el periodo solicitado', () => {
    const result = analyzePortfolioXray([{ symbol: 'NVDA', shares: 2 }], baseOptions);
    expect(result.comparisons).toHaveLength(1);
    expect(result.comparisons[0].period).toBe('1Y');
    expect(result.comparisons[0].spyReturnPct).toBeGreaterThan(0);
    expect(result.comparisons[0].portfolioReturnPct).not.toBeNull();
    expect(result.comparisons[0].points.length).toBeGreaterThan(200);
  });

  it('da guía para quien todavía no invierte', () => {
    const result = analyzePortfolioXray([], baseOptions);
    expect(result.riskScore).toBe(0);
    expect(result.beginnerGuide.length).toBeGreaterThanOrEqual(4);
    expect(result.beginnerGuide[0].title).toContain('goal');
  });

  it('expone desglose y pesos de metodología', () => {
    const result = analyzePortfolioXray([{ symbol: 'JPM', shares: 5 }], baseOptions);
    expect(Object.keys(result.riskBreakdown)).toEqual(Object.keys(DEFAULT_RISK_WEIGHTS));
    expect(result.methodology.riskWeights.concentration).toBe(0.35);
  });

  it('omite posiciones sin precio y lo advierte', () => {
    const result = analyzePortfolioXray([{ symbol: 'NOPE', shares: 5 }], baseOptions);
    expect(result.positions).toHaveLength(0);
    expect(result.warnings.join(' ')).toContain('NOPE');
  });

  it('añade ideas de valor excluyendo posiciones actuales', () => {
    const result = analyzePortfolioXray([{ symbol: 'JPM', shares: 5 }], {
      ...baseOptions,
      valueCandidates: [
        { symbol: 'JPM', name: 'JPMorgan', sector: 'Financial Services', price: 200, marketCap: 5e11, trailingPe: 10 },
        { symbol: 'BAC', name: 'Bank of America', sector: 'Financial Services', price: 40, marketCap: 3e11, trailingPe: 8, priceToBook: 0.9, dividendYield: 0.03 },
      ],
    });
    expect(result.valueIdeas.map((idea) => idea.symbol)).toEqual(['BAC']);
    expect(result.beginnerGuide.map((step) => step.title).join(' ')).toContain('value ideas below');
  });
});
