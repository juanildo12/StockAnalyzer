/**
 * Lógica pura de ventanas de trading SPY 0DTE / 3DTE (horario de Nueva York, ET).
 * Sin dependencias externas. Calcula ventana actual, próximo cambio y countdown.
 */

export type SpyTimingWindow = '0DTE' | 'BLACKOUT' | '3DTE' | 'CLOSED';

/** Franja de mercado regular aproximada en ET: 9:30–16:00 (NYSE). */
export const MARKET_OPEN_MIN = 9 * 60 + 30; // 9:30
export const MARKET_CLOSE_MIN = 16 * 60; // 16:00
export const BLACKOUT_START_MIN = 11 * 60 + 30; // 11:30
export const THREE_DTE_START_MIN = 13 * 60; // 13:00

export interface SpyTimingState {
  window: SpyTimingWindow;
  minutesNow: number;
  timeLabel: string;
  minutesToNext: number;
  nextLabel: string;
  windowLabel: string;
  windowDescription: string;
}

/**
 * Obtiene la hora actual en ET como minutos desde medianoche y componentes.
 */
export function nowInEastern(): {
  minutes: number;
  hours: number;
  minutesOfHour: number;
  seconds: number;
  dayOfWeek: number;
} {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    weekday: 'short',
  }).formatToParts(now);

  const getPart = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const hours = parseInt(getPart('hour') || '0', 10) % 24;
  const minutesOfHour = parseInt(getPart('minute') || '0', 10);
  const seconds = parseInt(getPart('second') || '0', 10);
  const wd = getPart('weekday');
  const dayMap: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const dayOfWeek = dayMap[wd] ?? now.getDay();

  const minutes = hours * 60 + minutesOfHour;
  return { minutes, hours, minutesOfHour, seconds, dayOfWeek };
}

export function formatCountdown(totalSeconds: number): string {
  if (totalSeconds <= 0) return '00:00:00';
  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  const s = totalSeconds % 60;
  const pad = (n: number) => n.toString().padStart(2, '0');
  if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

export function computeSpyTimingState(): SpyTimingState {
  const { minutes, hours, minutesOfHour, seconds, dayOfWeek } = nowInEastern();
  const timeLabel = `${hours.toString().padStart(2, '0')}:${minutesOfHour.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')} ET`;

  if (dayOfWeek === 0 || dayOfWeek === 6) {
    const daysUntilMon = dayOfWeek === 0 ? 1 : 2;
    const minutesUntilOpen = daysUntilMon * 24 * 60 - minutes + MARKET_OPEN_MIN;
    const secondsToNext = Math.max(0, minutesUntilOpen * 60 - seconds);
    return {
      window: 'CLOSED',
      minutesNow: minutes,
      timeLabel,
      minutesToNext: Math.ceil(secondsToNext / 60),
      nextLabel: 'Apertura (lun 9:30 ET)',
      windowLabel: 'Mercado cerrado',
      windowDescription: 'Fin de semana. Las ventanas 0DTE/3DTE aplican en horario regular (lun–vie).',
    };
  }

  if (minutes < MARKET_OPEN_MIN) {
    const secondsToOpen = (MARKET_OPEN_MIN - minutes) * 60 - seconds;
    return {
      window: 'CLOSED',
      minutesNow: minutes,
      timeLabel,
      minutesToNext: Math.ceil(secondsToOpen / 60),
      nextLabel: 'Apertura 9:30 ET (0DTE Eligible)',
      windowLabel: 'Mercado cerrado',
      windowDescription: 'Antes de la apertura. Prepárate para la ventana 0DTE.',
    };
  }

  if (minutes >= MARKET_CLOSE_MIN) {
    const isFri = dayOfWeek === 5;
    const daysUntilMon = isFri ? 3 : 1;
    const minutesUntilOpen = daysUntilMon * 24 * 60 - minutes + MARKET_OPEN_MIN;
    const secondsToNext = Math.max(0, minutesUntilOpen * 60 - seconds);
    return {
      window: 'CLOSED',
      minutesNow: minutes,
      timeLabel,
      minutesToNext: Math.ceil(secondsToNext / 60),
      nextLabel: isFri ? 'Apertura lun 9:30 ET' : 'Apertura 9:30 ET',
      windowLabel: 'Mercado cerrado',
      windowDescription: 'Después del cierre regular. Sin ventanas activas.',
    };
  }

  if (minutes >= MARKET_OPEN_MIN && minutes < BLACKOUT_START_MIN) {
    const secondsToNext = (BLACKOUT_START_MIN - minutes) * 60 - seconds;
    return {
      window: '0DTE',
      minutesNow: minutes,
      timeLabel,
      minutesToNext: Math.ceil(secondsToNext / 60),
      nextLabel: 'Blackout (11:30 ET)',
      windowLabel: '0DTE Eligible',
      windowDescription: 'Ventana para operar 0DTE si el setup lo permite. Disciplina primero.',
    };
  }

  if (minutes >= BLACKOUT_START_MIN && minutes < THREE_DTE_START_MIN) {
    const secondsToNext = (THREE_DTE_START_MIN - minutes) * 60 - seconds;
    return {
      window: 'BLACKOUT',
      minutesNow: minutes,
      timeLabel,
      minutesToNext: Math.ceil(secondsToNext / 60),
      nextLabel: '3DTE Eligible (13:00 ET)',
      windowLabel: 'Blackout – No Trade',
      windowDescription: 'Ventana de no operar. No tomar nuevos 0DTE; evita decisiones impulsivas.',
    };
  }

  const secondsToNext = (MARKET_CLOSE_MIN - minutes) * 60 - seconds;
  return {
    window: '3DTE',
    minutesNow: minutes,
    timeLabel,
    minutesToNext: Math.ceil(secondsToNext / 60),
    nextLabel: 'Cierre (16:00 ET)',
    windowLabel: '3DTE Eligible',
    windowDescription: 'Ventana para considerar 3DTE según el plan diario y reglas del sistema.',
  };
}

export function secondsToNextChange(): number {
  const { minutes, seconds, dayOfWeek } = nowInEastern();
  if (dayOfWeek === 0 || dayOfWeek === 6) {
    const daysUntilMon = dayOfWeek === 0 ? 1 : 2;
    const minutesUntilOpen = daysUntilMon * 24 * 60 - minutes + MARKET_OPEN_MIN;
    return Math.max(0, minutesUntilOpen * 60 - seconds);
  }
  if (minutes < MARKET_OPEN_MIN) {
    return Math.max(0, (MARKET_OPEN_MIN - minutes) * 60 - seconds);
  }
  if (minutes >= MARKET_CLOSE_MIN) {
    const isFri = dayOfWeek === 5;
    const daysUntilMon = isFri ? 3 : 1;
    const minutesUntilOpen = daysUntilMon * 24 * 60 - minutes + MARKET_OPEN_MIN;
    return Math.max(0, minutesUntilOpen * 60 - seconds);
  }
  if (minutes < BLACKOUT_START_MIN) {
    return Math.max(0, (BLACKOUT_START_MIN - minutes) * 60 - seconds);
  }
  if (minutes < THREE_DTE_START_MIN) {
    return Math.max(0, (THREE_DTE_START_MIN - minutes) * 60 - seconds);
  }
  return Math.max(0, (MARKET_CLOSE_MIN - minutes) * 60 - seconds);
}
