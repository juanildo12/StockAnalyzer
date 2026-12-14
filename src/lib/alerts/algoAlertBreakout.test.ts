import { describe, expect, it } from 'vitest';
import { describeAlgoBreakout } from './algoAlertBreakout';

describe('describeAlgoBreakout', () => {
  it('marca breakout alcista confirmado sobre la resistencia rota', () => {
    const out = describeAlgoBreakout({
      price: 105,
      changePercent: 3,
      levels: { resistance: 110, support: 98 },
      closes: [95, 96, 97, 98, 99, 100, 101, 102, 103, 105],
      pattern: 'breakout',
    });
    expect(out).toEqual({
      direction: 'bullish',
      breakout: { type: 'breakout', level: 103, distancePct: 0, status: 'confirmed' },
    });
  });

  it('marca breakout alcista cercano a la resistencia', () => {
    const out = describeAlgoBreakout({
      price: 99,
      changePercent: 1.2,
      levels: { resistance: 101, support: 94 },
      closes: [90, 92, 94, 95, 96, 97, 98, 99.5, 100, 99],
      pattern: 'volume_spike',
    });
    expect(out.direction).toBe('bullish');
    expect(out.breakout).toMatchObject({ type: 'breakout', level: 101, distancePct: 2, status: 'near' });
  });

  it('marca breakdown bajista confirmado bajo el soporte', () => {
    const out = describeAlgoBreakout({
      price: 92,
      changePercent: -2.4,
      levels: { resistance: 101, support: 95 },
      closes: [100, 99, 98, 97, 96, 95, 94, 93, 92],
      pattern: 'momentum_reversal',
    });
    expect(out.direction).toBe('bearish');
    expect(out.breakout).toMatchObject({ type: 'breakdown', level: 93, distancePct: 0, status: 'confirmed' });
  });

  it('marca breakdown bajista cercano al soporte', () => {
    const out = describeAlgoBreakout({
      price: 99,
      changePercent: -1,
      levels: { resistance: 105, support: 97 },
      closes: [100, 101, 102, 101, 100, 98, 99],
      pattern: 'volume_spike',
    });
    expect(out.direction).toBe('bearish');
    expect(out.breakout).toMatchObject({ type: 'breakdown', level: 97, distancePct: 2, status: 'near' });
  });

  it('no inventa breakout cuando el precio está lejos de ambos niveles', () => {
    const out = describeAlgoBreakout({
      price: 100,
      changePercent: 0,
      levels: { resistance: 115, support: 85 },
      closes: [98, 99, 100, 101, 100],
      pattern: 'accumulation',
    });
    expect(out).toEqual({ direction: 'neutral', breakout: null });
  });
});
