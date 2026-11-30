import { describe, it, expect } from 'vitest';
import {
  FREE_DAILY_LIMITS,
  FREE_QUOTA_ROUTES,
  freeQuotaDay,
  freeQuotaKey,
  matchFreeQuota,
} from './freeLimits';

describe('freeLimits', () => {
  it('asigna 5 usos diarios a cada servicio free', () => {
    expect(FREE_DAILY_LIMITS).toEqual({
      analysis: 5,
      screener: 5,
      briefing: 5,
      tradePicks: 5,
    });
    expect(FREE_QUOTA_ROUTES.every((r) => r.limit === 5)).toBe(true);
  });

  it('detecta las rutas con cuota exacta', () => {
    expect(matchFreeQuota('/api/stock')?.bucket).toBe('analysis');
    expect(matchFreeQuota('/api/screener')?.bucket).toBe('screener');
    expect(matchFreeQuota('/api/morning-briefing')?.bucket).toBe('briefing');
    expect(matchFreeQuota('/api/trade-picks/scan')?.bucket).toBe('tradePicks');
  });

  it('no confunde rutas parecidas ni subrutas ajenas', () => {
    expect(matchFreeQuota('/api/stocks')).toBeNull();
    expect(matchFreeQuota('/api/screener/graham')).toMatchObject({ bucket: 'screener' });
    expect(matchFreeQuota('/api/trade-picks/quotes')).toBeNull();
  });

  it('construye una clave diaria estable por usuario y bucket', () => {
    expect(freeQuotaDay(new Date('2026-11-30T23:59:00.000Z'))).toBe('2026-11-30');
    expect(freeQuotaKey('u1', '2026-11-30', 'analysis')).toBe(
      'free-quota:u1:2026-11-30:analysis'
    );
  });
});
