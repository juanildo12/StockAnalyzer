import { describe, it, expect } from 'vitest';
import {
  FREE_DAILY_LIMITS,
  FREE_QUOTA_ROUTES,
  freeQuotaDay,
  freeQuotaKey,
  matchAdvancedFreeQuota,
  matchFreeQuota,
} from './freeLimits';

describe('freeLimits', () => {
  it('asigna 5 usos diarios a los servicios base y 3 a las consultas avanzadas', () => {
    expect(FREE_DAILY_LIMITS).toEqual({
      analysis: 5,
      screener: 5,
      briefing: 5,
      tradePicks: 5,
      advanced: 3,
    });
    expect(FREE_QUOTA_ROUTES.every((r) => r.limit === 5)).toBe(true);
  });

  it('detecta las rutas con cuota exacta', () => {
    expect(matchFreeQuota('/api/stock')?.bucket).toBe('analysis');
    expect(matchFreeQuota('/api/screener')?.bucket).toBe('screener');
    expect(matchFreeQuota('/api/morning-briefing')?.bucket).toBe('briefing');
    expect(matchFreeQuota('/api/trade-picks/scan')?.bucket).toBe('tradePicks');
  });

  it('detecta las herramientas avanzadas con 3 usos diarios', () => {
    expect(matchAdvancedFreeQuota('/api/ai-coach')?.bucket).toBe('advanced');
    expect(matchAdvancedFreeQuota('/api/backtest')?.bucket).toBe('advanced');
    expect(matchAdvancedFreeQuota('/api/options-sim')?.bucket).toBe('advanced');
    expect(matchAdvancedFreeQuota('/api/gamma-screener')?.bucket).toBe('advanced');
    expect(matchAdvancedFreeQuota('/api/v1/ai/analysis')?.bucket).toBe('advanced');
    expect(matchAdvancedFreeQuota('/api/gamma-levels')).toBeNull();
    expect(matchAdvancedFreeQuota('/api/options-chain')).toBeNull();
    expect(matchAdvancedFreeQuota('/api/pro-signals')).toBeNull();
    expect(matchAdvancedFreeQuota('/api/prospect-pick')).toBeNull();
    expect(matchAdvancedFreeQuota('/api/stock')).toBeNull();
  });

  it('no cobra cuota avanzada al consultar gamma de un solo símbolo', () => {
    const mini = new URLSearchParams('symbols=AAPL&limit=1');
    const scan = new URLSearchParams('symbols=AAPL,MSFT');
    expect(matchAdvancedFreeQuota('/api/gamma-screener', mini)).toBeNull();
    expect(matchAdvancedFreeQuota('/api/gamma-screener', scan)?.bucket).toBe('advanced');
    expect(matchAdvancedFreeQuota('/api/gamma-screener', new URLSearchParams())?.bucket).toBe('advanced');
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
