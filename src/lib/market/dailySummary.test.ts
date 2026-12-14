import { describe, expect, it } from 'vitest';
import {
  aggregateDailyNewsSentiment,
  buildDailySummary,
  computeDailyCloses,
  type DailyEvent,
} from './dailySummary';
import type { DailyClose } from './pulse';

function series(rows: Array<[string, number]>): DailyClose[] {
  return rows.map(([date, close]) => ({ date, close }));
}

describe('dailySummary', () => {
  it('calcula el retorno del último cierre contra la sesión anterior', () => {
    const out = computeDailyCloses(
      { SPY: series([['2026-12-01', 98], ['2026-12-02', 100], ['2026-12-03', 102]]), QQQ: [] },
      '2026-12-03',
      ['SPY', 'QQQ']
    );
    expect(out[0]).toMatchObject({ symbol: 'SPY', close: 102, prevClose: 100, dayReturnPct: 2, asOf: '2026-12-03' });
    expect(out[1].dayReturnPct).toBeNull();
  });

  it('agrega sentimiento solo de noticias clasificadas', () => {
    expect(aggregateDailyNewsSentiment([
      { sentiment: 'positive' }, { sentiment: 'positive' }, { sentiment: 'negative' }, { sentiment: undefined },
    ])).toEqual({ positive: 2, negative: 1, neutral: 0, total: 3, net: 0.33 });
    expect(aggregateDailyNewsSentiment([{ sentiment: null }])).toBeNull();
  });

  it('filtra eventos al día ET y ordena por importancia', () => {
    const events: DailyEvent[] = [
      { iso: '2026-12-02', title: 'Ayer', type: 'economic', importance: 99 },
      { iso: '2026-12-03', title: 'Resultados AAA', type: 'earnings', importance: 82, symbol: 'AAA' },
      { iso: '2026-12-03', title: 'CPI', type: 'economic', importance: 90 },
    ];
    const out = buildDailySummary({ asOf: new Date('2026-12-03T21:00:00Z'), events });
    expect(out.events.map(e => e.title)).toEqual(['CPI', 'Resultados AAA']);
    expect(out.outlook.watchlist).toEqual(['AAA']);
  });

  it('genera sesgo alcista/bajista con datos reales y confianza', () => {
    const base = {
      asOf: new Date('2026-12-03T21:00:00Z'),
      series: {
        SPY: series([['2026-12-02', 100], ['2026-12-03', 102]]),
        QQQ: series([['2026-12-02', 100], ['2026-12-03', 101]]),
      },
      events: [{ iso: '2026-12-03', title: 'Resultados AAA', type: 'earnings', importance: 82, symbol: 'AAA' }],
      newsSentiment: { positive: 8, negative: 2, neutral: 0, total: 10, net: 0.6 },
      pulse: { score: 70, zone: 'Greed', delta5d: 1, pUp5d: 58, ciLow: 50, ciHigh: 66, baselinePUp: 52, edgePp: 6 },
    };
    const up = buildDailySummary(base);
    expect(up.outlook.bias).toBe('bullish');
    expect(up.outlook.confidence).toBe('high');
    expect(up.available).toBe(true);

    const down = buildDailySummary({
      ...base,
      series: {
        SPY: series([['2026-12-02', 100], ['2026-12-03', 98]]),
        QQQ: series([['2026-12-02', 100], ['2026-12-03', 99]]),
      },
      newsSentiment: { positive: 1, negative: 9, neutral: 0, total: 10, net: -0.8 },
    });
    expect(down.outlook.bias).toBe('bearish');
  });

  it('genera insights de amplitud y riesgo con los índices reales', () => {
    const out = buildDailySummary({
      asOf: new Date('2026-12-03T21:00:00Z'),
      series: {
        SPY: series([['2026-12-02', 100], ['2026-12-03', 101.2]]),
        QQQ: series([['2026-12-02', 100], ['2026-12-03', 101.0]]),
        IWM: series([['2026-12-02', 100], ['2026-12-03', 100.2]]),
        RSP: series([['2026-12-02', 100], ['2026-12-03', 100.3]]),
      },
    });
    const insights = out.outlook.insights || [];
    expect(insights.map(i => i.tag)).toContain('Amplitud');
    expect(insights.map(i => i.tag)).toContain('Riesgo');
    expect(insights[0].text).toContain('El resto del mercado no acompaña');
    expect(insights[0].text.length).toBeGreaterThan(100);
  });

  it('detecta divergencia entre el precio y el Market Pulse', () => {
    const out = buildDailySummary({
      asOf: new Date('2026-12-03T21:00:00Z'),
      series: {
        SPY: series([['2026-12-02', 100], ['2026-12-03', 102]]),
        QQQ: series([['2026-12-02', 100], ['2026-12-03', 102]]),
      },
      pulse: { score: 30, zone: 'Fear', delta5d: null, pUp5d: null, ciLow: null, ciHigh: null, baselinePUp: null, edgePp: null },
    });
    const insights = out.outlook.insights || [];
    expect(insights.some(i => i.tag === 'Pulso' && i.text.includes('poca confirmación'))).toBe(true);
  });

  it('genera un párrafo narrativo único y apto para X', () => {
    const out = buildDailySummary({
      asOf: new Date('2026-12-03T21:00:00Z'),
      series: {
        SPY: series([['2026-12-02', 100], ['2026-12-03', 102]]),
        QQQ: series([['2026-12-02', 100], ['2026-12-03', 102]]),
      },
      pulse: { score: 30, zone: 'Fear', delta5d: null, pUp5d: null, ciLow: null, ciHigh: null, baselinePUp: null, edgePp: null },
    });
    const narrative = out.outlook.narrative || '';
    expect(narrative).toContain('Market Pulse 30/100');
    expect(narrative).not.toContain('\n');
    expect(narrative.length).toBeLessThanOrEqual(197);
  });

  it('explica la rotación en un solo párrafo', () => {
    const out = buildDailySummary({
      asOf: new Date('2026-12-03T21:00:00Z'),
      series: {
        SPY: series([['2026-12-02', 100], ['2026-12-03', 99.1]]),
        QQQ: series([['2026-12-02', 100], ['2026-12-03', 98.4]]),
        IWM: series([['2026-12-02', 100], ['2026-12-03', 98.9]]),
        RSP: series([['2026-12-02', 100], ['2026-12-03', 99.2]]),
      },
      pulse: { score: 37, zone: 'Fear', delta5d: null, pUp5d: null, ciLow: null, ciHigh: null, baselinePUp: null, edgePp: null },
    });
    const narrative = out.outlook.narrative || '';
    expect(narrative).toMatch(/growth led the decline|tech led the selling|weakness concentrated in growth|Tech led the move|Growth bore the brunt/);
    expect(narrative).toMatch(/Defensive rotation|rotation, not a broad selloff|rotating, not fleeing/);
    expect(narrative).toContain('Market Pulse 37/100');
    expect(narrative.length).toBeLessThanOrEqual(197);
  });

  it('elige la divergencia dominante del día', () => {
    const out = buildDailySummary({
      asOf: new Date('2026-12-03T21:00:00Z'),
      series: {
        SPY: series([['2026-12-02', 100], ['2026-12-03', 99.0]]),
        QQQ: series([['2026-12-02', 100], ['2026-12-03', 98.5]]),
        IWM: series([['2026-12-02', 100], ['2026-12-03', 98.2]]),
        RSP: series([['2026-12-02', 100], ['2026-12-03', 99.0]]),
      },
      pulse: { score: 35, zone: 'Fear', delta5d: null, pUp5d: null, ciLow: null, ciHigh: null, baselinePUp: null, edgePp: null },
    });
    const narrative = out.outlook.narrative || '';
    expect(narrative).toMatch(/small caps lagged|small caps stayed weak|avoided small caps|Small caps were the weak spot|Risk stayed off/);
    expect(narrative).not.toMatch(/growth led the decline|tech led the selling|weakness concentrated in growth|Tech led the move|Growth bore the brunt/);
  });

  it('cambia el wording sin cambiar la señal', () => {
    const buildAt = (asOf: string) => buildDailySummary({
      asOf: new Date(asOf),
      series: {
        SPY: series([['2026-12-02', 100], ['2026-12-03', 99.1]]),
        QQQ: series([['2026-12-02', 100], ['2026-12-03', 98.4]]),
        IWM: series([['2026-12-02', 100], ['2026-12-03', 98.9]]),
        RSP: series([['2026-12-02', 100], ['2026-12-03', 99.2]]),
      },
      pulse: { score: 37, zone: 'Fear', delta5d: null, pUp5d: null, ciLow: null, ciHigh: null, baselinePUp: null, edgePp: null },
    }).outlook.narrative || '';
    const first = buildAt('2026-12-03T21:00:00Z');
    const second = buildAt('2026-12-03T21:00:30Z');
    expect(first).not.toBe(second);
    expect(first).toContain('Market Pulse 37/100');
    expect(second).toContain('Market Pulse 37/100');
  });

  it('cae a una lectura simple cuando no hay divergencias', () => {
    const out = buildDailySummary({
      asOf: new Date('2026-12-03T21:00:00Z'),
      series: { SPY: series([['2026-12-02', 100], ['2026-12-03', 101]]) },
    });
    expect(out.outlook.insights).toHaveLength(1);
    expect(out.outlook.insights?.[0].tag).toBe('Lectura');
  });

  it('no inventa datos cuando no hay series, pulse ni eventos', () => {
    const out = buildDailySummary({ asOf: new Date('2026-12-03T21:00:00Z') });
    expect(out.available).toBe(false);
    expect(out.indices.every(i => i.dayReturnPct === null)).toBe(true);
    expect(out.warnings.some(w => w.includes('No hay datos suficientes'))).toBe(true);
  });
});
