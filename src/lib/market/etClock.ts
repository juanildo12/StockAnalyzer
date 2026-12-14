/**
 * Hora y día de la semana en la zona horaria del mercado (America/New_York).
 * Centralizado para que las ventanas de publicación de X usen siempre ET.
 */
export function etClock(date: Date): { weekday: string; hour: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
    hour: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const weekday = parts.find((p) => p.type === 'weekday')?.value || '';
  const rawHour = Number(parts.find((p) => p.type === 'hour')?.value || '0');
  return { weekday, hour: rawHour === 24 ? 0 : rawHour };
}

export const X_POST_WINDOW_START_HOUR = 14;
export const X_POST_WINDOW_END_HOUR = 19;

/** true si la hora ET está dentro de la ventana de publicación 14:00–19:00. */
export function isInXPostWindow(hour: number): boolean {
  return hour >= X_POST_WINDOW_START_HOUR && hour < X_POST_WINDOW_END_HOUR;
}
