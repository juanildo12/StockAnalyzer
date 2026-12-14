import { describe, expect, it } from 'vitest';
import { buildPriceVsEps, type AnnualFundamentalPoint, type TtmFundamentalPoint } from './priceVsEps';

function prices(rows: Array<[string, number]>) {
  return rows.map(([date, close]) => ({ date, close }));
}

function annual(rows: Array<[string, number, number, number]>): AnnualFundamentalPoint[] {
  return rows.map(([date, eps, revenue, shares]) => ({ date, eps, revenue, shares }));
}

function dailyPrices(start: string, days: number, close: number) {
  const startMs = Date.parse(`${start}T00:00:00Z`);
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(startMs + index * 86400000).toISOString().slice(0, 10);
    return { date, close };
  });
}

const annualRows = annual([
  ['2020-12-31', 2, 1000, 100],
  ['2021-12-31', 3, 1200, 100],
  ['2022-12-31', 4, 1500, 100],
  ['2023-12-31', 5, 1800, 100],
  ['2024-12-31', 6, 2100, 100],
  ['2025-12-31', 7, 2400, 100],
]);

const priceRows = dailyPrices('2021-01-01', 1826, 60);

describe('buildPriceVsEps', () => {
  it('calcula valor justo, escenarios y estadisticas historicas', () => {
    const out = buildPriceVsEps({
      symbol: 'TEST',
      annual: annualRows,
      priceSeries: priceRows,
      current: {
        price: 60,
        eps: 8,
        forwardEps: 9,
        forwardGrowthPct: 12,
        revenuePerShare: 20,
        currency: 'USD',
        financialCurrency: 'USD',
      },
      asOf: '2025-12-31',
    });

    expect(out.available).toBe(true);
    expect(out.epsTtm).toBe(8);
    expect(out.vps).toBe(20);
    expect(out.referencePe).toBeGreaterThan(0);
    expect(out.fairValue).toBeGreaterThan(0);
    expect(out.scenarios.base.method).toBe('historical_percentiles');
    expect(out.scenarios.bear.fairValue).toBeLessThan(out.scenarios.base.fairValue as number);
    expect(out.scenarios.bull.fairValue).toBeGreaterThan(out.scenarios.base.fairValue as number);
    expect(out.peHistory.fiveYear.available).toBe(true);
    expect(out.peHistory.fiveYear.median).toBeGreaterThan(0);
    expect(out.peHistory.tenYear.available).toBe(false);
    expect(out.series.at(-1)?.eps).toBe(8);
    expect(out.series.at(-1)?.price).toBe(60);
    expect(out.annual).toHaveLength(6);
    expect(out.verdict).toBe('undervalued');
  });

  it('no usa un EPS antes de que exista el reporte', () => {
    const out = buildPriceVsEps({
      symbol: 'TEST',
      annual: annual([
        ['2022-12-31', 2, 1000, 100],
        ['2023-12-31', 3, 1200, 100],
      ]),
      priceSeries: prices([
        ['2023-01-15', 50],
        ['2023-03-05', 60],
        ['2024-01-01', 70],
        ['2024-03-15', 80],
      ]),
      current: { price: 80, eps: 4, currency: 'USD', financialCurrency: 'USD' },
      asOf: '2024-03-15',
    });

    expect(out.available).toBe(true);
    expect(out.series.find((point) => point.date === '2023-01-15')?.eps).toBeNull();
    expect(out.series.find((point) => point.date === '2023-03-05')?.eps).toBe(2);
    expect(out.series.find((point) => point.date === '2024-01-01')?.eps).toBe(2);
    expect(out.series.find((point) => point.date === '2024-03-15')?.eps).toBe(4);
  });

  it('marca sobrevalorada cuando el precio esta muy por encima del valor justo', () => {
    const out = buildPriceVsEps({
      symbol: 'TEST',
      annual: annualRows,
      priceSeries: priceRows,
      current: { price: 400, eps: 8, currency: 'USD', financialCurrency: 'USD' },
      asOf: '2025-12-31',
    });

    expect(out.available).toBe(true);
    expect(out.upsidePct).toBeLessThan(-10);
    expect(out.verdict).toBe('overvalued');
  });

  it('calcula forward valuation con el multiplo historico y expone el forward P/E actual', () => {
    const out = buildPriceVsEps({
      symbol: 'TEST',
      annual: annualRows,
      priceSeries: priceRows,
      current: { price: 60, eps: 8, forwardEps: 9, currency: 'USD', financialCurrency: 'USD' },
      asOf: '2025-12-31',
    });

    expect(out.forwardValuation.available).toBe(true);
    expect(out.forwardValuation.eps).toBe(9);
    expect(out.forwardValuation.currentForwardPe).toBeCloseTo(60 / 9, 5);
    expect(out.forwardValuation.multipleUsed).toBe(out.referencePe);
    expect(out.forwardValuation.fairValue).toBeCloseTo(9 * (out.referencePe as number), 5);
    expect(out.forwardValuation.upsidePct).toBeCloseTo(((out.forwardValuation.fairValue as number) - 60) / 60 * 100, 5);
  });

  it('calcula PEG solo con crecimiento positivo', () => {
    const out = buildPriceVsEps({
      symbol: 'TEST',
      annual: annualRows,
      priceSeries: priceRows,
      current: { price: 60, eps: 8, currency: 'USD', financialCurrency: 'USD' },
      asOf: '2025-12-31',
    });

    expect(out.peg.available).toBe(true);
    expect(out.peg.growthSource).toBe('annual_yoy');
    expect(out.peg.growthPct).toBeCloseTo((7 - 6) / 6 * 100, 5);
    expect(out.peg.value).toBeCloseTo((60 / 8) / ((7 - 6) / 6 * 100), 5);
  });

  it('no calcula PEG con crecimiento negativo', () => {
    const out = buildPriceVsEps({
      symbol: 'TEST',
      annual: annual([
        ['2022-12-31', 6, 1000, 100],
        ['2023-12-31', 4, 1000, 100],
        ['2024-12-31', 3, 1000, 100],
      ]),
      priceSeries: prices([['2025-06-01', 30]]),
      current: { price: 30, eps: 3, currency: 'USD', financialCurrency: 'USD' },
      asOf: '2025-06-01',
    });

    expect(out.peg.available).toBe(false);
    expect(out.peg.value).toBeNull();
    expect(out.peg.reason).toContain('Crecimiento');
  });

  it('bloquea la valoracion si precio y fundamentales usan monedas distintas', () => {
    const out = buildPriceVsEps({
      symbol: 'TEST',
      annual: annualRows,
      priceSeries: priceRows,
      current: { price: 60, eps: 8, currency: 'USD', financialCurrency: 'EUR' },
      asOf: '2025-12-31',
    });

    expect(out.available).toBe(false);
    expect(out.verdict).toBe('unavailable');
    expect(out.reason).toContain('monedas');
    expect(out.quality.checks.find((check) => check.id === 'currency')?.status).toBe('fail');
  });

  it('no inventa valor justo si el EPS no es positivo', () => {
    const out = buildPriceVsEps({
      symbol: 'TEST',
      annual: annual([['2024-12-31', -1, 1000, 100]]),
      priceSeries: prices([['2025-06-01', 20]]),
      current: { price: 20, eps: -1, currency: 'USD', financialCurrency: 'USD' },
      asOf: '2025-06-01',
    });

    expect(out.available).toBe(false);
    expect(out.verdict).toBe('unavailable');
    expect(out.reason).toContain('EPS');
  });

  it('calcula crecimiento TTM y advierte si difiere del cierre fiscal', () => {
    const ttmRows: TtmFundamentalPoint[] = [
      { date: '2023-06-30', eps: 4, revenue: 1000, shares: 100, currency: 'USD' },
      { date: '2023-09-30', eps: 4.5, revenue: 1000, shares: 100, currency: 'USD' },
      { date: '2023-12-31', eps: 5, revenue: 1000, shares: 100, currency: 'USD' },
      { date: '2024-03-31', eps: 5.5, revenue: 1000, shares: 100, currency: 'USD' },
      { date: '2024-06-30', eps: 6, revenue: 1000, shares: 100, currency: 'USD' },
    ];
    const out = buildPriceVsEps({
      symbol: 'TEST',
      annual: annual([
        ['2022-12-31', 6, 1000, 100],
        ['2023-12-31', 5, 1000, 100],
      ]),
      ttm: ttmRows,
      priceSeries: prices([['2024-06-30', 50]]),
      current: { price: 50, eps: 6, currency: 'USD', financialCurrency: 'USD' },
      asOf: '2024-06-30',
    });

    expect(out.growth.ttmYoYPct).toBeCloseTo(50, 5);
    expect(out.growth.ttmVsAnnualPct).toBeCloseTo(20, 5);
    expect(out.growth.warning).toContain('TTM');
  });

  it('limita la serie a la cantidad maxima de puntos', () => {
    const daily = dailyPrices('2021-01-01', 200, 100);
    const out = buildPriceVsEps({
      symbol: 'TEST',
      annual: annualRows,
      priceSeries: daily,
      current: { price: 400, eps: 5, currency: 'USD', financialCurrency: 'USD' },
      asOf: daily.at(-1)?.date,
      maxSeriesPoints: 50,
    });

    expect(out.available).toBe(true);
    expect(out.series.length).toBeLessThanOrEqual(50);
    expect(out.series.at(-1)?.date).toBe(daily.at(-1)?.date);
  });
});
