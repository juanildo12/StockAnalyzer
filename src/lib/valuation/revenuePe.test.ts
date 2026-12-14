import { describe, expect, it } from 'vitest';
import { buildRevenuePe, type RevenuePeActualInput } from './revenuePe';

function actuals(rows: Array<[string, number, number]>): RevenuePeActualInput[] {
  return rows.map(([date, revenue, eps]) => ({ date, revenue, eps, source: 'yahoo' }));
}

const prices = [
  { date: '2024-03-31', close: 50 },
  { date: '2024-06-30', close: 60 },
  { date: '2024-09-30', close: 70 },
  { date: '2024-12-31', close: 80 },
  { date: '2025-03-31', close: 90 },
  { date: '2025-06-30', close: 100 },
  { date: '2025-12-31', close: 120 },
];

describe('buildRevenuePe', () => {
  it('construye ingresos trimestrales, TTM y forward P/E con la estimacion anual', () => {
    const out = buildRevenuePe({
      actuals: actuals([
        ['2024-03-31', 100, 1],
        ['2024-06-30', 110, 1.1],
        ['2024-09-30', 120, 1.2],
        ['2024-12-31', 130, 1.3],
        ['2025-03-31', 140, 1.4],
      ]),
      estimates: [
        { period: '0y', endDate: '2025-12-31', revenue: 700, eps: 7 },
        { period: '+1y', endDate: '2026-12-31', revenue: 840, eps: 8.4 },
      ],
      prices,
      currentPrice: 120,
      fiscalYearEnd: '12-31',
      forwardEpsCurrent: 8.4,
      currency: 'USD',
      asOf: '2025-06-30',
    });

    expect(out.available).toBe(true);
    expect(out.ttmRevenue).toBe(500);
    expect(out.latestActual?.date).toBe('2025-03-31');
    expect(out.latestYoYPct).toBeCloseTo(40, 5);
    expect(out.nextFyEstimate?.label).toBe('FY2026E');
    expect(out.nextFyEstimate?.revenue).toBe(840);
    expect(out.nextFyEstimate?.growthPct).toBeCloseTo(20, 5);
    expect(out.forwardEpsNow).toBe(8.4);
    expect(out.forwardPeNow).toBeCloseTo(120 / 8.4, 5);
    expect(out.source).toBe('yahoo');
  });

  it('ajusta el EPS por splits posteriores a la fecha del dato', () => {
    const out = buildRevenuePe({
      actuals: actuals([
        ['2024-03-31', 100, 10],
        ['2024-06-30', 100, 5],
      ]),
      prices,
      splits: [{ date: '2024-06-01', numerator: 2, denominator: 1 }],
      fiscalYearEnd: '12-31',
      asOf: '2024-06-30',
    });

    const first = out.points.find((point) => point.date === '2024-03-31');
    const second = out.points.find((point) => point.date === '2024-06-30');
    expect(first?.eps).toBeCloseTo(5, 6);
    expect(second?.eps).toBeCloseTo(5, 6);
  });

  it('no vuelve a ajustar el EPS de SEC que ya llega ajustado', () => {
    const out = buildRevenuePe({
      actuals: [{
        date: '2024-03-31',
        revenue: 100,
        eps: 5,
        filed: '2024-07-01',
        epsAdjusted: true,
        source: 'sec',
      }, {
        date: '2024-06-30',
        revenue: 100,
        eps: 5,
        filed: '2024-07-01',
        epsAdjusted: true,
        source: 'sec',
      }],
      prices,
      splits: [{ date: '2024-06-01', numerator: 2, denominator: 1 }],
      fiscalYearEnd: '12-31',
      asOf: '2024-06-30',
    });

    expect(out.points.find((point) => point.date === '2024-03-31')?.eps).toBe(5);
    expect(out.points.find((point) => point.date === '2024-06-30')?.eps).toBe(5);
  });

  it('modela los trimestres que faltan desde la estimacion anual', () => {
    const out = buildRevenuePe({
      actuals: actuals([
        ['2024-03-31', 100, 1],
        ['2024-06-30', 100, 1],
        ['2024-09-30', 100, 1],
        ['2024-12-31', 100, 1],
        ['2025-03-31', 200, 2],
        ['2025-06-30', 300, 3],
      ]),
      estimates: [
        { period: '0y', endDate: '2025-12-31', revenue: 1000, eps: 10 },
      ],
      prices,
      fiscalYearEnd: '12-31',
      asOf: '2025-06-30',
    });

    const modeled = out.points.filter((point) => point.kind === 'modeled');
    expect(modeled).toHaveLength(2);
    expect(modeled.reduce((sum, point) => sum + (point.revenue ?? 0), 0)).toBeCloseTo(500, 0);
    expect(out.warnings.some((warning) => warning.includes('estacionalidad'))).toBe(true);
  });

  it('no inventa un grafico con menos de dos trimestres de ingresos', () => {
    const out = buildRevenuePe({
      actuals: actuals([['2024-03-31', 100, 1]]),
      prices,
      fiscalYearEnd: '12-31',
      asOf: '2024-06-30',
    });

    expect(out.available).toBe(false);
    expect(out.points).toHaveLength(0);
    expect(out.reason).toContain('suficientes');
  });
});
