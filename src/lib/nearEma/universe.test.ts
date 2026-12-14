import { describe, it, expect } from 'vitest';
import {
  SP500_LIQUID,
  NASDAQ_LIQUID,
  NEAR_EMA_UNIVERSE,
  NEAR_EMA_SYMBOL_RE,
  nearEmaUniverse,
  normalizeNearEmaSymbols,
} from './universe';

describe('universo Cerca de EMAs', () => {
  it('todos los símbolos son válidos y no hay duplicados en la unión', () => {
    for (const s of NEAR_EMA_UNIVERSE) expect(s).toMatch(NEAR_EMA_SYMBOL_RE);
    expect(new Set(NEAR_EMA_UNIVERSE).size).toBe(NEAR_EMA_UNIVERSE.length);
  });

  it('incluye las grandes líquidas de ambos índices', () => {
    for (const s of ['AAPL', 'MSFT', 'NVDA', 'AMZN', 'META', 'JPM', 'XOM']) {
      expect(NEAR_EMA_UNIVERSE).toContain(s);
    }
    for (const s of ['AVGO', 'TSLA', 'COST', 'PLTR', 'MSTR', 'SMCI']) {
      expect(NEAR_EMA_UNIVERSE).toContain(s);
    }
  });

  it('tiene un tamaño razonable para escanear', () => {
    expect(SP500_LIQUID.length).toBeGreaterThanOrEqual(80);
    expect(NASDAQ_LIQUID.length).toBeGreaterThanOrEqual(70);
    expect(NEAR_EMA_UNIVERSE.length).toBeGreaterThanOrEqual(120);
    expect(NEAR_EMA_UNIVERSE.length).toBeLessThanOrEqual(200);
  });

  it('intercala S&P 500 y Nasdaq para que el top cubra ambos', () => {
    const top = nearEmaUniverse(20);
    expect(top).toContain('AAPL');
    expect(top).toContain('NVDA');
    expect(top).toContain('AVGO');
    expect(top).toContain('COST');
  });

  it('recorta por limit sin mutar el universo', () => {
    expect(nearEmaUniverse(10)).toHaveLength(10);
    expect(nearEmaUniverse(0)).toEqual(NEAR_EMA_UNIVERSE);
    expect(nearEmaUniverse()).toEqual(NEAR_EMA_UNIVERSE);
    expect(NEAR_EMA_UNIVERSE.length).toBeGreaterThan(10);
  });

  it('normaliza listas personalizadas (mayúsculas, dedupe, descarta inválidos)', () => {
    expect(normalizeNearEmaSymbols(['aapl', 'AAPL', 'brk-b', 'bad symbol', '', 'NVDA'])).toEqual([
      'AAPL',
      'BRK-B',
      'NVDA',
    ]);
  });
});
