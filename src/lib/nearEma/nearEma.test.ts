import { describe, it, expect } from 'vitest';
import {
  EMA_PERIODS,
  emaSeries,
  emaStack,
  nearestMetric,
  classifyEma,
  buildNearEmaRow,
  DEFAULT_NEAR_EMA_CONFIG,
  type EmaMetric,
  type NearEmaBar,
  type EmaPeriod,
} from './nearEma';

function bars(closes: number[], start = '2026-01-01'): NearEmaBar[] {
  const startMs = Date.parse(`${start}T00:00:00Z`);
  return closes.map((close, i) => ({
    date: new Date(startMs + i * 86_400_000).toISOString().slice(0, 10),
    close,
  }));
}

function constBars(n: number, value = 100): NearEmaBar[] {
  return bars(new Array(n).fill(value));
}

function metric(period: EmaPeriod, distPct: number | null, extra: Partial<EmaMetric> = {}): EmaMetric {
  return {
    period,
    value: 100,
    distPct,
    side: 'above',
    near: false,
    crossToday: null,
    crossedSessionsAgo: null,
    slopePct: null,
    ...extra,
  };
}

describe('emaSeries', () => {
  it('siembra con la SMA y deja null antes de period-1', () => {
    const out = emaSeries([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 3);
    expect(out[0]).toBeNull();
    expect(out[1]).toBeNull();
    expect(out[2]).toBeCloseTo(2, 10); // SMA(1,2,3)
    expect(out[3]).toBeCloseTo(3, 10); // 4*0.5 + 2*0.5
    expect(out[9]).toBeCloseTo(9, 10);
  });

  it('serie constante → EMA igual al valor desde la semilla', () => {
    const out = emaSeries(new Array(15).fill(100), 8);
    expect(out[6]).toBeNull();
    for (let i = 7; i < out.length; i++) expect(out[i]).toBeCloseTo(100, 10);
  });

  it('datos insuficientes → todo null', () => {
    expect(emaSeries([1, 2, 3], 8).every((v) => v === null)).toBe(true);
    expect(emaSeries([], 8)).toEqual([]);
    expect(emaSeries([1, 2, 3], 0).every((v) => v === null)).toBe(true);
  });
});

describe('emaStack', () => {
  it('detecta alineación alcista y bajista', () => {
    expect(emaStack({ 8: 120, 21: 110, 50: 105, 200: 100 })).toBe('up');
    expect(emaStack({ 8: 100, 21: 105, 50: 110, 200: 120 })).toBe('down');
  });

  it('sin EMA200 usa las tres primeras', () => {
    expect(emaStack({ 8: 120, 21: 110, 50: 105, 200: null })).toBe('up');
    expect(emaStack({ 8: 100, 21: 105, 50: 110, 200: null })).toBe('down');
  });

  it('mixta cuando las medias no están ordenadas', () => {
    expect(emaStack({ 8: 120, 21: 100, 50: 110, 200: 105 })).toBe('mixed');
    expect(emaStack({ 8: null, 21: 100, 50: 110, 200: 105 })).toBe('na');
  });
});

describe('nearestMetric / classifyEma', () => {
  it('elige la EMA con menor distancia absoluta', () => {
    expect(nearestMetric([metric(8, 2), metric(21, -1), metric(50, 3)])?.period).toBe(21);
    expect(nearestMetric([metric(8, null), metric(21, -0.4)])?.period).toBe(21);
    expect(nearestMetric([])).toBeNull();
    expect(nearestMetric([metric(8, null)])).toBeNull();
  });

  it('el cruce tiene prioridad sobre la proximidad', () => {
    expect(classifyEma(metric(8, 0.2, { crossToday: 'up' }), 1.5)).toBe('cross_up');
    expect(classifyEma(metric(8, -0.2, { crossToday: 'down' }), 1.5)).toBe('cross_down');
  });

  it('cerca arriba/abajo según el umbral', () => {
    expect(classifyEma(metric(8, 0.9), 1.5)).toBe('near_above');
    expect(classifyEma(metric(8, -0.9), 1.5)).toBe('near_below');
    expect(classifyEma(metric(8, 2.1), 1.5)).toBe('above');
    expect(classifyEma(metric(8, -2.1), 1.5)).toBe('below');
  });

  it('sin datos → na', () => {
    expect(classifyEma(null)).toBe('na');
    expect(classifyEma(metric(8, null))).toBe('na');
  });
});

describe('buildNearEmaRow — datos y validación', () => {
  it('devuelve null con menos de dos cierres válidos', () => {
    expect(buildNearEmaRow('X', [])).toBeNull();
    expect(buildNearEmaRow('X', null)).toBeNull();
    expect(buildNearEmaRow('X', [{ date: '2026-01-01', close: 100 }])).toBeNull();
    expect(buildNearEmaRow('X', [{ date: '2026-01-01', close: null }, { date: '2026-01-02', close: 0 }])).toBeNull();
  });

  it('calcula precio, cierre previo y cambio', () => {
    const row = buildNearEmaRow('TEST', bars([100, 110]))!;
    expect(row.symbol).toBe('TEST');
    expect(row.price).toBe(110);
    expect(row.prevClose).toBe(100);
    expect(row.changePct).toBeCloseTo(10, 10);
    expect(row.bars).toBe(2);
    expect(row.asOf).toBe('2026-01-02');
  });

  it('filtra cierres inválidos y ordena/fechas duplicadas por fecha', () => {
    const row = buildNearEmaRow('TEST', [
      { date: '2026-01-03', close: 130 },
      { date: '2026-01-01', close: 100 },
      { date: '2026-01-02', close: null },
      { date: '2026-01-02', close: 120 },
      { date: '2026-01-03', close: 140 }, // duplicado: gana el último
    ])!;
    expect(row.bars).toBe(3);
    expect(row.price).toBe(140);
    expect(row.prevClose).toBe(120);
    expect(row.asOf).toBe('2026-01-03');
  });

  it('respeta la lista de periodos', () => {
    const row = buildNearEmaRow('TEST', constBars(60), { periods: [8, 21] })!;
    expect(row.emas.map((m) => m.period)).toEqual([8, 21]);
  });
});

describe('buildNearEmaRow — EMAs y señales', () => {
  it('serie constante: precio en la EMA (at), distancia 0 y cerca', () => {
    const row = buildNearEmaRow('TEST', constBars(250))!;
    expect(row.emas).toHaveLength(EMA_PERIODS.length);
    for (const m of row.emas) {
      expect(m.value).toBeCloseTo(100, 10);
      expect(m.distPct).toBeCloseTo(0, 10);
      expect(m.side).toBe('at');
      expect(m.near).toBe(true);
    }
    expect(row.quality).toBe('full');
    expect(row.nearest?.distPct).toBeCloseTo(0, 10);
  });

  it('precio por encima de la EMA → distancia positiva y no cerca si supera el umbral', () => {
    const row = buildNearEmaRow('TEST', bars([...new Array(10).fill(100), 110]))!;
    const m8 = row.emas.find((m) => m.period === 8)!;
    expect(m8.value).toBeLessThan(110);
    expect(m8.distPct!).toBeGreaterThan(0);
    expect(m8.side).toBe('above');
    expect(m8.near).toBe(false);
  });

  it('detecta cruce al alza hoy', () => {
    const row = buildNearEmaRow('TEST', bars([...new Array(9).fill(100), 98, 105]))!;
    const m8 = row.emas.find((m) => m.period === 8)!;
    expect(m8.crossToday).toBe('up');
    expect(m8.crossedSessionsAgo).toBe(0);
    expect(classifyEma(m8)).toBe('cross_up');
    expect(row.tags).toContain('cross-8-up');
  });

  it('detecta cruce a la baja hoy', () => {
    const row = buildNearEmaRow('TEST', bars([...new Array(9).fill(100), 102, 95]))!;
    const m8 = row.emas.find((m) => m.period === 8)!;
    expect(m8.crossToday).toBe('down');
    expect(m8.crossedSessionsAgo).toBe(0);
    expect(classifyEma(m8)).toBe('cross_down');
  });

  it('cuenta sesiones desde el último cruce y respeta crossLookback', () => {
    const closes = [...new Array(9).fill(100), 98, 105, 106];
    const row = buildNearEmaRow('TEST', bars(closes))!;
    const m8 = row.emas.find((m) => m.period === 8)!;
    expect(m8.crossToday).toBeNull();
    expect(m8.crossedSessionsAgo).toBe(1);
    expect(row.tags).toContain('cross1-8');

    const strict = buildNearEmaRow('TEST', bars(closes), { crossLookback: 0 })!;
    expect(strict.emas.find((m) => m.period === 8)!.crossedSessionsAgo).toBeNull();
  });

  it('mide la pendiente de la EMA (positiva/negativa)', () => {
    const up = buildNearEmaRow('TEST', bars(Array.from({ length: 40 }, (_, i) => 100 + i)))!;
    const down = buildNearEmaRow('TEST', bars(Array.from({ length: 40 }, (_, i) => 200 - i)))!;
    expect(up.emas.find((m) => m.period === 8)!.slopePct!).toBeGreaterThan(0);
    expect(down.emas.find((m) => m.period === 8)!.slopePct!).toBeLessThan(0);
  });

  it('usa el umbral configurado para "cerca"', () => {
    const near = buildNearEmaRow('TEST', constBars(20), { thresholdPct: 0.01 })!;
    const notNear = buildNearEmaRow('TEST', constBars(20), { thresholdPct: -1 })!;
    // distancia 0 sigue siendo <= 0.01, pero con umbral negativo deja de ser near
    expect(near.emas[0].near).toBe(true);
    expect(notNear.emas[0].near).toBe(false);
  });

  it('marca calidad parcial sin historia suficiente para la EMA200', () => {
    const row = buildNearEmaRow('TEST', constBars(50))!;
    expect(row.quality).toBe('partial');
    expect(row.emas.find((m) => m.period === 200)!.value).toBeNull();
    expect(row.emas.find((m) => m.period === 200)!.distPct).toBeNull();
    const m8 = row.emas.find((m) => m.period === 8)!;
    expect(typeof m8.value).toBe('number');
  });

  it('stack y tags de alineación/EMA200', () => {
    const up = buildNearEmaRow('TEST', bars(Array.from({ length: 260 }, (_, i) => 100 + i)))!;
    expect(up.stack).toBe('up');
    expect(up.tags).toContain('stack-up');
    expect(up.tags).toContain('above-200');

    const down = buildNearEmaRow('TEST', bars(Array.from({ length: 260 }, (_, i) => 400 - i)))!;
    expect(down.stack).toBe('down');
    expect(down.tags).toContain('stack-down');
    expect(down.tags).toContain('below-200');
  });

  it('usa los valores por defecto documentados', () => {
    expect(DEFAULT_NEAR_EMA_CONFIG.periods).toEqual([8, 21, 50, 200]);
    expect(DEFAULT_NEAR_EMA_CONFIG.thresholdPct).toBe(1.5);
    expect(DEFAULT_NEAR_EMA_CONFIG.crossLookback).toBe(3);
    expect(DEFAULT_NEAR_EMA_CONFIG.slopeLookback).toBe(5);
  });
});
