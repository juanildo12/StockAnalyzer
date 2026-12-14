import { describe, it, expect, vi, afterEach } from 'vitest';
import { computeSpyTimingState, formatCountdown } from './time';

function setUtc(iso: string) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(iso));
}

afterEach(() => {
  vi.useRealTimers();
});

// Nota: enero en Nueva York es EST (UTC-5), así que ET = UTC-5.
describe('formatCountdown', () => {
  it('formatea horas:min:seg y mm:ss', () => {
    expect(formatCountdown(3661)).toBe('01:01:01');
    expect(formatCountdown(125)).toBe('02:05');
    expect(formatCountdown(0)).toBe('00:00:00');
    expect(formatCountdown(-10)).toBe('00:00:00');
  });
});

describe('computeSpyTimingState — ventanas ET', () => {
  it('lunes 9:30 ET es 0DTE', () => {
    setUtc('2026-01-05T14:30:00Z');
    const s = computeSpyTimingState();
    expect(s.window).toBe('0DTE');
    expect(s.timeLabel).toBe('09:30:00 ET');
  });

  it('lunes 11:30 ET es BLACKOUT', () => {
    setUtc('2026-01-05T16:30:00Z');
    expect(computeSpyTimingState().window).toBe('BLACKOUT');
  });

  it('lunes 13:00 ET es 3DTE', () => {
    setUtc('2026-01-05T18:00:00Z');
    expect(computeSpyTimingState().window).toBe('3DTE');
  });

  it('antes de abrir es CLOSED', () => {
    setUtc('2026-01-05T13:00:00Z'); // 8:00 ET
    const s = computeSpyTimingState();
    expect(s.window).toBe('CLOSED');
    expect(s.nextLabel).toContain('9:30');
  });

  it('después de cerrar es CLOSED', () => {
    setUtc('2026-01-05T21:00:00Z'); // 16:00 ET
    expect(computeSpyTimingState().window).toBe('CLOSED');
  });

  it('fin de semana es CLOSED', () => {
    setUtc('2026-01-03T18:00:00Z'); // sábado
    expect(computeSpyTimingState().window).toBe('CLOSED');
  });
});
