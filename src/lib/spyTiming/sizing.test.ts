import { describe, it, expect } from 'vitest';
import { computeSpySizing } from './sizing';

describe('computeSpySizing', () => {
  it('calcula contratos con la fórmula documentada', () => {
    const r = computeSpySizing({ accountSize: 10000, riskPct: 1, premium: 2.5, stopPct: 20 });
    expect(r.riskDollars).toBe(100);
    expect(r.riskPerContract).toBe(50);
    expect(r.contracts).toBe(2);
    expect(r.insufficient).toBe(false);
  });

  it('devuelve 0 contratos (insuficiente) si el riesgo no alcanza para uno', () => {
    const r = computeSpySizing({ accountSize: 1000, riskPct: 1, premium: 5, stopPct: 20 });
    expect(r.riskDollars).toBe(10);
    expect(r.riskPerContract).toBe(100);
    expect(r.contracts).toBe(0);
    expect(r.insufficient).toBe(true);
  });

  it('usa floor, nunca redondea hacia arriba', () => {
    const r = computeSpySizing({ accountSize: 1000, riskPct: 1, premium: 1.5, stopPct: 20 });
    expect(r.riskDollars).toBe(10);
    expect(r.riskPerContract).toBe(30);
    expect(r.contracts).toBe(0);
  });

  it('rechaza cuenta inválida', () => {
    expect(computeSpySizing({ accountSize: 0, riskPct: 1, premium: 2.5, stopPct: 20 }).insufficient).toBe(true);
    expect(computeSpySizing({ accountSize: Number.NaN, riskPct: 1, premium: 2.5, stopPct: 20 }).contracts).toBe(0);
  });

  it('rechaza riesgo, premium o stop <= 0', () => {
    expect(computeSpySizing({ accountSize: 10000, riskPct: 0, premium: 2.5, stopPct: 20 }).insufficient).toBe(true);
    expect(computeSpySizing({ accountSize: 10000, riskPct: 1, premium: 0, stopPct: 20 }).insufficient).toBe(true);
    expect(computeSpySizing({ accountSize: 10000, riskPct: 1, premium: 2.5, stopPct: 0 }).insufficient).toBe(true);
  });
});
