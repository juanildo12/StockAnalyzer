import { describe, expect, it } from 'vitest';
import { FUNNEL_STEPS, funnelDay, isFunnelEvent, lastFunnelDays } from './funnel';

describe('analytics funnel', () => {
  it('reconoce solo los eventos del embudo', () => {
    expect(isFunnelEvent('visit')).toBe(true);
    expect(isFunnelEvent('first_analysis')).toBe(true);
    expect(isFunnelEvent('trade_pick_open')).toBe(true);
    expect(isFunnelEvent('unknown')).toBe(false);
    expect(isFunnelEvent(null)).toBe(false);
  });

  it('define las etapas en orden de activación', () => {
    expect(FUNNEL_STEPS.map((step) => step.event)).toEqual([
      'visit',
      'signup_start',
      'signup',
      'first_analysis',
      'briefing_view',
      'trade_pick_open',
      'return_7d',
    ]);
  });

  it('usa días UTC estables', () => {
    expect(funnelDay(new Date('2026-12-01T23:59:59.000Z'))).toBe('2026-12-01');
    expect(funnelDay(new Date('2026-12-02T00:00:00.000Z'))).toBe('2026-12-02');
  });

  it('limita la ventana entre 1 y 90 días y empieza hoy', () => {
    const days = lastFunnelDays(3, new Date('2026-12-01T12:00:00.000Z'));
    expect(days).toEqual(['2026-12-01', '2026-11-30', '2026-11-29']);
    expect(lastFunnelDays(0).length).toBe(1);
    expect(lastFunnelDays(500).length).toBe(90);
  });
});
