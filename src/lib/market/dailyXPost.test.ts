import { describe, expect, it } from 'vitest';
import type { DailySummaryResult } from './dailySummary';
import { DAILY_X_POST_URL, buildDailyInsightXPost, buildDailyXPost, dailyXPostStatus, isDailyXPostWindow } from './dailyXPost';

function summary(overrides: Partial<DailySummaryResult> = {}): DailySummaryResult {
  return {
    available: true,
    indices: [
      { symbol: 'SPY', close: 680, prevClose: 672, dayReturnPct: 1.2, asOf: '2026-12-03' },
      { symbol: 'QQQ', close: 620, prevClose: 614, dayReturnPct: 1.0, asOf: '2026-12-03' },
    ],
    pulse: { score: 40.039, zone: 'neutral', delta5d: null, pUp5d: null, ciLow: null, ciHigh: null, baselinePUp: null, edgePp: null },
    events: [
      { iso: '2026-12-03', title: 'Existing Home Sales', type: 'economic', importance: 90 },
      { iso: '2026-12-03', title: 'Interest Rate', type: 'economic', importance: 90 },
    ],
    outlook: {
      bias: 'bullish', confidence: 'medium', headline: 'Cierre alcista',
      scenarios: [], risks: [], watchlist: [], score: 62,
      insights: [{ tag: 'Amplitud', text: 'El avance lo lideran las megacaps: SPY +1.2% vs RSP +0.3%. El resto del mercado no acompaña; el rally depende de pocos nombres y es más frágil.' }],
      narrative: 'S&P +1.2% vs Nasdaq +1.0%: the move concentrated in growth. Not a broad buy signal: it depends on few names. Market Pulse 40/100: context and price aligned.',
    },
    etDate: '2026-12-03',
    weekday: 'jueves',
    newsSentiment: null,
    notes: [],
    warnings: [],
    ...overrides,
  };
}

describe('dailyXPost', () => {
  it('activa el post de 14:00 a 19:00 ET entre semana', () => {
    expect(isDailyXPostWindow(new Date('2026-12-03T18:59:00Z'))).toBe(false);
    expect(isDailyXPostWindow(new Date('2026-12-03T19:00:00Z'))).toBe(true);
    expect(isDailyXPostWindow(new Date('2026-12-03T23:59:00Z'))).toBe(true);
    expect(isDailyXPostWindow(new Date('2026-12-04T00:00:00Z'))).toBe(false);
    expect(isDailyXPostWindow(new Date('2026-12-06T20:00:00Z'))).toBe(false);
  });

  it('cambia el estado de publicación durante el día', () => {
    expect(dailyXPostStatus(new Date('2026-12-03T13:00:00Z'))).toBe('pre');
    expect(dailyXPostStatus(new Date('2026-12-03T19:30:00Z'))).toBe('open');
    expect(dailyXPostStatus(new Date('2026-12-04T00:30:00Z'))).toBe('post');
    expect(dailyXPostStatus(new Date('2026-12-06T18:00:00Z'))).toBe('weekend');
  });

  it('usa el párrafo narrativo con UTM', () => {
    const post = buildDailyXPost(summary());
    expect(post).toContain('the move concentrated in growth');
    expect(post).toContain('Details:');
    expect(post).toContain('$SPY $QQQ $NVDA $SPCX $ANT $ONDS');
    expect(post).toContain(DAILY_X_POST_URL);
    expect(post.length).toBeLessThanOrEqual(280);
  });

  it('acepta una semilla para rotar el wording', () => {
    const data = summary({
      indices: [
        { symbol: 'SPY', close: 99, prevClose: 100, dayReturnPct: -1.0, asOf: '2026-12-03' },
        { symbol: 'QQQ', close: 98.4, prevClose: 100, dayReturnPct: -1.6, asOf: '2026-12-03' },
        { symbol: 'IWM', close: 97.9, prevClose: 100, dayReturnPct: -2.1, asOf: '2026-12-03' },
        { symbol: 'RSP', close: 99, prevClose: 100, dayReturnPct: -1.0, asOf: '2026-12-03' },
      ],
      pulse: { score: 35, zone: 'fear', delta5d: null, pUp5d: null, ciLow: null, ciHigh: null, baselinePUp: null, edgePp: null },
    });
    const a = buildDailyXPost(data, 1000);
    const b = buildDailyXPost(data, 7000);
    expect(a).not.toBe(b);
    expect(a).toContain('Details:');
    expect(b).toContain('$SPY $QQQ $NVDA $SPCX $ANT $ONDS');
    expect(a.length).toBeLessThanOrEqual(280);
    expect(b.length).toBeLessThanOrEqual(280);
  });

  it('publica el insight descriptivo completo sin recortar', () => {
    const text = 'S&P -1.2% vs Nasdaq -1.9%: growth led the decline; the rest held up. Defensive rotation, not indiscriminate selling. Market Pulse 36/100: not just one session.';
    const post = buildDailyInsightXPost(text);
    expect(post).toContain('not indiscriminate selling.');
    expect(post).not.toContain('…');
    expect(post.length).toBeLessThanOrEqual(280);
  });

  it('construye un post de insight con enlace y recorta si hace falta', () => {
    const normal = buildDailyInsightXPost('El avance lo lideran las megacaps.');
    expect(normal).toContain('El avance lo lideran las megacaps.');
    expect(normal).toContain(DAILY_X_POST_URL);
    expect(normal.length).toBeLessThanOrEqual(280);

    const long = buildDailyInsightXPost('x'.repeat(400));
    expect(long.length).toBeLessThanOrEqual(280);
    expect(long).toContain('$SPY $QQQ $NVDA $SPCX $ANT $ONDS');
  });

  it('mantiene el post bajo 280 aunque los nombres sean largos', () => {
    const post = buildDailyXPost(summary({
      events: [
        { iso: '2026-12-03', title: 'A'.repeat(80), type: 'economic', importance: 90 },
        { iso: '2026-12-03', title: 'B'.repeat(80), type: 'economic', importance: 90 },
      ],
      outlook: { ...summary().outlook, insights: [], narrative: undefined },
    }));
    expect(post.length).toBeLessThanOrEqual(280);
    expect(post).toContain('the agenda brings');
  });

  it('degrada sin retornos ni pulso', () => {
    const post = buildDailyXPost(summary({
      indices: [], pulse: null, events: [],
      outlook: { ...summary().outlook, bias: 'neutral', insights: [], narrative: undefined },
    }));
    expect(post).toContain('The market closed mixed');
    expect(post).toContain(DAILY_X_POST_URL);
    expect(post.length).toBeLessThanOrEqual(280);
  });
});
