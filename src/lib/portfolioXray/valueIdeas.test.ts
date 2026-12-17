import { describe, expect, it } from 'vitest';
import { buildValueIdeas, type XrayValueCandidate } from './valueIdeas';

function candidate(overrides: Partial<XrayValueCandidate> & { symbol: string }): XrayValueCandidate {
  return {
    name: overrides.symbol,
    sector: 'Financial Services',
    price: 40,
    marketCap: 50_000_000_000,
    trailingPe: 9,
    priceToBook: 1.1,
    dividendYield: 0.03,
    returnOnEquity: 0.14,
    debtToEquity: 0.5,
    freeCashflow: 3_000_000_000,
    fiftyTwoWeekHigh: 55,
    ...overrides,
  };
}

const options = {
  heldSymbols: [] as string[],
  sectorWeights: {},
  dominantThemes: [] as string[],
};

describe('portfolio xray — value ideas', () => {
  it('excluye símbolos ya en el portafolio', () => {
    const ideas = buildValueIdeas([
      candidate({ symbol: 'JPM' }),
      candidate({ symbol: 'BAC' }),
    ], { ...options, heldSymbols: ['jpm'] });
    expect(ideas.map((idea) => idea.symbol)).toEqual(['BAC']);
  });

  it('ordena por atractivo de valoración y calidad', () => {
    const ideas = buildValueIdeas([
      candidate({ symbol: 'EXPENSIVE', trailingPe: 28, priceToBook: 5, dividendYield: 0 }),
      candidate({ symbol: 'CHEAP', trailingPe: 7, priceToBook: 0.8, dividendYield: 0.04 }),
    ], options);
    expect(ideas[0].symbol).toBe('CHEAP');
    expect(ideas[0].verdict).toBe('strong');
    expect(ideas[0].reasons.join(' ')).toContain('P/E 7');
  });

  it('penaliza sectores ya sobreponderados', () => {
    const cheap = candidate({ symbol: 'CHEAP' });
    const balanced = candidate({ symbol: 'BALANCED', sector: 'Healthcare', industry: 'Pharmaceuticals' });
    const ideas = buildValueIdeas([cheap, balanced], {
      ...options,
      sectorWeights: { 'Financial Services': 50 },
    });
    expect(ideas[0].symbol).toBe('BALANCED');
  });

  it('penaliza temas dominantes del portafolio', () => {
    const ideas = buildValueIdeas([candidate({ symbol: 'BANK' })], {
      ...options,
      dominantThemes: ['Financials'],
    });
    expect(ideas[0].caveats.join(' ')).toContain('dominant');
  });

  it('descarta candidatos sin datos de valoración utilizables', () => {
    const ideas = buildValueIdeas([
      candidate({ symbol: 'NO_DATA', trailingPe: -3, priceToBook: 0, dividendYield: 0 }),
      candidate({ symbol: 'OK', trailingPe: 11 }),
    ], options);
    expect(ideas.map((idea) => idea.symbol)).toEqual(['OK']);
  });

  it('no inventa métricas ausentes y muestra advertencias', () => {
    const ideas = buildValueIdeas([
      candidate({ symbol: 'SPARSE', trailingPe: 10, priceToBook: null, returnOnEquity: null, freeCashflow: null }),
    ], options);
    expect(ideas[0].metrics.priceToBook).toBeNull();
    expect(ideas[0].metrics.roePct).toBeNull();
    expect(ideas[0].caveats.join(' ')).toContain('price-to-book');
  });

  it('limita ideas por sector y por tema', () => {
    const ideas = buildValueIdeas([
      candidate({ symbol: 'A' }),
      candidate({ symbol: 'B' }),
      candidate({ symbol: 'C' }),
    ], options);
    expect(ideas).toHaveLength(2);
  });

  it('respeta el máximo solicitado', () => {
    const ideas = buildValueIdeas([
      candidate({ symbol: 'A', sector: 'Energy' }),
      candidate({ symbol: 'B', sector: 'Healthcare' }),
      candidate({ symbol: 'C', sector: 'Utilities' }),
    ], { ...options, max: 2 });
    expect(ideas).toHaveLength(2);
  });
});
