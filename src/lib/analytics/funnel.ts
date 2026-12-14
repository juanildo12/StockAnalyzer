export const FUNNEL_EVENTS = [
  'visit',
  'signup_start',
  'signup',
  'signup_error',
  'first_analysis',
  'briefing_view',
  'trade_pick_open',
  'return_7d',
] as const;

export type FunnelEvent = (typeof FUNNEL_EVENTS)[number];

export interface FunnelStepDefinition {
  event: FunnelEvent;
  label: string;
  hint: string;
}

export interface FunnelStepSnapshot {
  event: FunnelEvent;
  label: string;
  hint: string;
  unique: number;
  today: number;
  total?: number;
  totalToday?: number;
  pctOfVisit: number;
}

export interface FunnelTrendPoint {
  day: string;
  counts: Record<FunnelEvent, number>;
  totals?: Partial<Record<FunnelEvent, number>>;
}

export interface FunnelSnapshot {
  available: boolean;
  days: number;
  trendDays: number;
  generatedAt: string;
  steps: FunnelStepSnapshot[];
  trend: FunnelTrendPoint[];
}

export const FUNNEL_STEPS: FunnelStepDefinition[] = [
  { event: 'visit', label: 'Visitas', hint: 'Visitantes únicos que abren la app' },
  { event: 'signup_start', label: 'Clic en registro', hint: 'Pulsan registrarse o iniciar sesión (Google o email)' },
  { event: 'signup', label: 'Sesión iniciada', hint: 'Completan el registro/login' },
  { event: 'first_analysis', label: 'Primer análisis', hint: 'Primera ficha de acción cargada correctamente' },
  { event: 'briefing_view', label: 'Briefing', hint: 'Abren el briefing de mercado' },
  { event: 'trade_pick_open', label: 'Trade Pick', hint: 'Abren un setup de la focus list' },
  { event: 'return_7d', label: 'Retorno 7d', hint: 'Vuelven a la app al menos 7 días después' },
];

export function isFunnelEvent(value: unknown): value is FunnelEvent {
  return typeof value === 'string' && (FUNNEL_EVENTS as readonly string[]).includes(value);
}

export function funnelDay(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function lastFunnelDays(days: number, now = new Date()): string[] {
  const safe = Math.max(1, Math.min(90, Math.round(days)));
  return Array.from({ length: safe }, (_, index) => {
    const date = new Date(now);
    date.setUTCDate(date.getUTCDate() - index);
    return funnelDay(date);
  });
}
