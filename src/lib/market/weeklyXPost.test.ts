import { describe, expect, it } from 'vitest';
import type { WeeklySummaryResult } from './weeklySummary';
import { WEEKLY_X_POST_URL, buildWeeklyXPost, isWeeklyXPostWindow } from './weeklyXPost';

function summary(overrides: Partial<WeeklySummaryResult> = {}): WeeklySummaryResult {
  return {
    available: true,
    indices: [
      { symbol: 'SPY', close: 680, prevClose: 669.3, weeklyReturnPct: 1.6, sessions: 5, asOf: '2026-12-04' },
      { symbol: 'QQQ', close: 620, prevClose: 605.5, weeklyReturnPct: 2.4, sessions: 5, asOf: '2026-12-04' },
    ],
    pulse: { score: 40.039, zone: 'neutral', delta5d: null, pUp5d: null, ciLow: null, ciHigh: null, baselinePUp: null, edgePp: null },
    events: [
      { iso: '2026-12-07', title: 'Existing Home Sales', type: 'economic', importance: 90 },
      { iso: '2026-12-09', title: 'Interest Rate', type: 'economic', importance: 90 },
      { iso: '2026-12-10', title: 'Core Inflation Rate MoM', type: 'economic', importance: 90 },
    ],
    outlook: {
      bias: 'bullish', confidence: 'medium', headline: 'Semana alcista',
      scenarios: [], risks: [], watchlist: [], score: 3,
    },
    etDate: '2026-12-04',
    weekday: 'viernes',
    reviewWindow: true,
    weekKey: '2026-W49',
    weekLabel: '30 nov – 4 dic',
    currentStart: '2026-11-30',
    currentEnd: '2026-12-04',
    nextWeek: { start: '2026-12-07', end: '2026-12-11', label: '7 dic – 11 dic' },
    newsSentiment: null,
    aiUsed: false,
    notes: [],
    warnings: [],
    ...overrides,
  };
}

describe('weeklyXPost', () => {
  it('activa el post viernes a domingo de 14:00 a 19:00 ET', () => {
    // 2026-12-04 es viernes; diciembre es EST (UTC-5).
    expect(isWeeklyXPostWindow(new Date('2026-12-03T19:00:00Z'))).toBe(false); // jueves
    expect(isWeeklyXPostWindow(new Date('2026-12-04T18:59:00Z'))).toBe(false); // viernes 13:59 ET
    expect(isWeeklyXPostWindow(new Date('2026-12-04T19:00:00Z'))).toBe(true); // viernes 14:00 ET
    expect(isWeeklyXPostWindow(new Date('2026-12-05T14:00:00Z'))).toBe(false); // sábado 9:00 ET
    expect(isWeeklyXPostWindow(new Date('2026-12-05T19:00:00Z'))).toBe(true); // sábado 14:00 ET
    expect(isWeeklyXPostWindow(new Date('2026-12-06T23:59:00Z'))).toBe(true); // domingo 18:59 ET
    expect(isWeeklyXPostWindow(new Date('2026-12-07T00:00:00Z'))).toBe(false); // domingo 19:00 ET
    expect(isWeeklyXPostWindow(new Date('2026-12-07T20:00:00Z'))).toBe(false); // lunes 15:00 ET
  });

  it('genera un post con retornos, pulso, catalizadores y UTM', () => {
    const post = buildWeeklyXPost(summary());
    expect(post).toContain('Semana alcista');
    expect(post).toContain('SPY +1.6%, QQQ +2.4%');
    expect(post).toContain('Market Pulse: 40/100 (neutral)');
    expect(post).toContain('pero la próxima llega con decisión de tipos e IPC subyacente');
    expect(post).toContain(WEEKLY_X_POST_URL);
    expect(post.length).toBeLessThanOrEqual(280);
  });

  it('mantiene el post bajo 280 aunque los nombres sean largos', () => {
    const post = buildWeeklyXPost(summary({
      events: [
        { iso: '2026-12-07', title: 'A'.repeat(80), type: 'economic', importance: 90 },
        { iso: '2026-12-08', title: 'B'.repeat(80), type: 'economic', importance: 90 },
      ],
    }));
    expect(post.length).toBeLessThanOrEqual(280);
    expect(post).toContain('la próxima llega con');
  });

  it('degrada sin retornos ni pulso', () => {
    const post = buildWeeklyXPost(summary({ indices: [], pulse: null, events: [] }));
    expect(post).toContain('Semana alcista');
    expect(post).toContain(WEEKLY_X_POST_URL);
    expect(post.length).toBeLessThanOrEqual(280);
  });
});
