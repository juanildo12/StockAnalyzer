import type { FunnelSnapshot } from './funnel';

export interface AdminAccountCounts {
  totalUsers: number;
  trialActive: number;
  paidActive: number;
  free: number;
}

export interface AdminTrendRow {
  day: string;
  visits: number;
  visitTotal: number;
  signups: number;
  activated: number;
  briefings: number;
  tradePicks: number;
  returning: number;
}

export interface AdminDropoff {
  fromLabel: string;
  toLabel: string;
  conversionPct: number;
  lostUnique: number;
}

export interface AdminReportMetrics {
  days: number;
  trendDays: number;
  visits: number;
  totalVisits: number;
  signups: number;
  activated: number;
  briefings: number;
  tradePicks: number;
  returning: number;
  todayVisits: number;
  totalTodayVisits: number;
  todaySignups: number;
  todayActivated: number;
  visitsPerDay: number;
  totalVisitsPerDay: number;
  signupRate: number;
  activationRate: number;
  briefingRate: number;
  tradePickRate: number;
  returnRate: number;
  trend: AdminTrendRow[];
  accounts: AdminAccountCounts;
  topDropoff: AdminDropoff | null;
}

export type InsightSeverity = 'good' | 'watch' | 'critical';
export type InsightEffort = 'low' | 'medium' | 'high';
export type InsightImpact = 'low' | 'medium' | 'high';

export interface AdminInsightAction {
  title: string;
  why: string;
  effort: InsightEffort;
  impact: InsightImpact;
}

export interface AdminInsights {
  headline: string;
  severity: InsightSeverity;
  observations: string[];
  actions: AdminInsightAction[];
  experiment: string;
  source: 'ai' | 'rules';
  model?: string;
  generatedAt?: string;
  memoryApplied?: string[];
}

export interface CompletedGrowthAction {
  id: string;
  title: string;
  aliases: string[];
  completedAt: string;
  evidence: string;
}

// Registro de mejoras ya implementadas. La IA lo recibe en el prompt y,
// además, filtramos cualquier acción repetida antes de devolverla.
export const COMPLETED_GROWTH_ACTIONS: CompletedGrowthAction[] = [
  {
    id: 'guest-preview',
    title: 'Mostrar valor antes del login',
    aliases: [
      'vista previa',
      'analisis antes del login',
      'analisis real antes de registrarte',
      'antes de pedir la cuenta',
      'antes del registro',
      'sin login',
      'sin cuenta',
    ],
    completedAt: '2026-12-02',
    evidence: 'La landing ya muestra un análisis real de una acción antes de pedir la cuenta, con CTA a registro y retorno al mismo ticker.',
  },
];

const GROWTH_BACKLOG: AdminInsightAction[] = [
  {
    title: 'Testear el CTA con beneficio concreto',
    why: 'Con la vista previa ya activa, prueba un CTA orientado al resultado: “Analiza tu acción gratis en 10 segundos”.',
    effort: 'low',
    impact: 'high',
  },
  {
    title: 'Añadir prueba social junto al CTA',
    why: 'Un caso real o un dato de uso reduce la incertidumbre justo antes de crear la cuenta.',
    effort: 'low',
    impact: 'medium',
  },
  {
    title: 'Medir qué ticker convierte mejor en la vista previa',
    why: 'Si AAPL, NVDA o TSLA convierten distinto, usa el que mejor funcione como ejemplo por defecto.',
    effort: 'low',
    impact: 'medium',
  },
  {
    title: 'Pedir la cuenta justo después del primer análisis',
    why: 'El momento de mayor intención es cuando el visitante ya vio su análisis; ahí el registro tiene más contexto.',
    effort: 'medium',
    impact: 'high',
  },
  {
    title: 'Email semanal con el catalizador de la semana',
    why: 'Un resumen recurrente con una razón concreta para volver mejora la retención.',
    effort: 'medium',
    impact: 'medium',
  },
  {
    title: 'Compartir el análisis en X con enlace al ticker',
    why: 'Cada análisis puede convertirse en una pieza de captación con un enlace directo a la vista previa.',
    effort: 'low',
    impact: 'high',
  },
];

function normalizeInsightText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export function matchesCompletedGrowthAction(title: string): CompletedGrowthAction | null {
  const normalizedTitle = normalizeInsightText(title);
  if (!normalizedTitle) return null;
  return COMPLETED_GROWTH_ACTIONS.find((action) => {
    const candidates = [action.title, ...action.aliases].map(normalizeInsightText);
    return candidates.some((candidate) => candidate.length > 3 && normalizedTitle.includes(candidate));
  }) ?? null;
}

export function applyGrowthMemory(insights: AdminInsights): AdminInsights {
  const kept = insights.actions.filter((action) => !matchesCompletedGrowthAction(action.title));
  const used = new Set(kept.map((action) => normalizeInsightText(action.title)));
  const replacements = GROWTH_BACKLOG.filter((action) => {
    const key = normalizeInsightText(action.title);
    return !used.has(key) && !matchesCompletedGrowthAction(action.title);
  });
  const actions = [...kept, ...replacements].slice(0, 3);
  return {
    ...insights,
    actions,
    memoryApplied: COMPLETED_GROWTH_ACTIONS.map((action) => action.title),
  };
}

function pct(part: number, total: number): number {
  return total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
}

function rounded(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function buildAdminMetrics(funnel: FunnelSnapshot, accounts: AdminAccountCounts): AdminReportMetrics {
  const byEvent = new Map(funnel.steps.map((step) => [step.event, step]));
  const visitStep = byEvent.get('visit');
  const visits = visitStep?.unique ?? 0;
  const totalVisits = visitStep?.total ?? visits;
  const signups = byEvent.get('signup')?.unique ?? 0;
  const activated = byEvent.get('first_analysis')?.unique ?? 0;
  const briefings = byEvent.get('briefing_view')?.unique ?? 0;
  const tradePicks = byEvent.get('trade_pick_open')?.unique ?? 0;
  const returning = byEvent.get('return_7d')?.unique ?? 0;

  const trend = funnel.trend.map((point) => ({
    day: point.day,
    visits: point.counts.visit ?? 0,
    visitTotal: point.totals?.visit ?? point.counts.visit ?? 0,
    signups: point.counts.signup ?? 0,
    activated: point.counts.first_analysis ?? 0,
    briefings: point.counts.briefing_view ?? 0,
    tradePicks: point.counts.trade_pick_open ?? 0,
    returning: point.counts.return_7d ?? 0,
  }));

  let topDropoff: AdminDropoff | null = null;
  for (let index = 1; index < funnel.steps.length; index += 1) {
    const from = funnel.steps[index - 1];
    const to = funnel.steps[index];
    const conversionPct = pct(to.unique, from.unique);
    const lostUnique = Math.max(0, from.unique - to.unique);
    if (from.unique > 0 && (!topDropoff || conversionPct < topDropoff.conversionPct)) {
      topDropoff = { fromLabel: from.label, toLabel: to.label, conversionPct, lostUnique };
    }
  }

  return {
    days: funnel.days,
    trendDays: funnel.trendDays,
    visits,
    totalVisits,
    signups,
    activated,
    briefings,
    tradePicks,
    returning,
    todayVisits: visitStep?.today ?? 0,
    totalTodayVisits: visitStep?.totalToday ?? visitStep?.today ?? 0,
    todaySignups: byEvent.get('signup')?.today ?? 0,
    todayActivated: byEvent.get('first_analysis')?.today ?? 0,
    visitsPerDay: rounded(visits / Math.max(1, funnel.days)),
    totalVisitsPerDay: rounded(totalVisits / Math.max(1, funnel.days)),
    signupRate: pct(signups, visits),
    activationRate: pct(activated, visits),
    briefingRate: pct(briefings, visits),
    tradePickRate: pct(tradePicks, visits),
    returnRate: pct(returning, visits),
    trend,
    accounts,
    topDropoff,
  };
}

export function ruleBasedAdminInsights(metrics: AdminReportMetrics): AdminInsights {
  const lowTraffic = metrics.visits === 0 || metrics.visitsPerDay < 5;
  const weakSignup = metrics.visits >= 10 && metrics.signupRate < 20;
  const weakActivation = metrics.signups >= 3 && metrics.activationRate < 45;
  const weakRetention = metrics.signups >= 3 && metrics.returnRate < 10;
  const paidShare = pct(metrics.accounts.paidActive, metrics.accounts.totalUsers);
  const weakPaid = metrics.accounts.totalUsers > 0 && paidShare < 8;

  const observations: string[] = [];
  if (metrics.visits === 0) {
    observations.push('No hay visitas registradas en el periodo: primero hay que resolver la captación.');
  } else {
    observations.push(`${metrics.visits} visitantes únicos en ${metrics.days} días (${metrics.visitsPerDay}/día).`);
    observations.push(`Visita → sesión: ${metrics.signupRate}% (${metrics.signups}).`);
    observations.push(`Visita → primer análisis: ${metrics.activationRate}% (${metrics.activated}).`);
  }
  if (metrics.topDropoff) {
    observations.push(
      `Mayor fuga: ${metrics.topDropoff.fromLabel} → ${metrics.topDropoff.toLabel}, ` +
      `${metrics.topDropoff.conversionPct}% de conversión (${metrics.topDropoff.lostUnique} se pierden).`,
    );
  }
  if (metrics.accounts.totalUsers > 0) {
    observations.push(
      `${metrics.accounts.totalUsers} usuarios: ${metrics.accounts.paidActive} de pago, ` +
      `${metrics.accounts.trialActive} en trial, ${metrics.accounts.free} free.`,
    );
  }

  const actions: AdminInsightAction[] = [];
  if (lowTraffic) {
    actions.push({
      title: 'Publicar 3 piezas de mercado esta semana',
      why: 'Con menos de 5 visitas/día el problema principal es el alcance, no la interfaz.',
      effort: 'medium',
      impact: 'high',
    });
    actions.push({
      title: 'Convertir el resumen semanal en imán de tráfico',
      why: 'Ya tienes contenido recurrente: publícalo en X/LinkedIn con un enlace UTM y mide qué formato trae más visitas.',
      effort: 'low',
      impact: 'high',
    });
  }
  if (weakSignup) {
    actions.push({
      title: 'Testear el CTA con beneficio concreto',
      why: `Solo el ${metrics.signupRate}% de las visitas inicia sesión. La vista previa ya enseña valor: ahora prueba un CTA orientado al resultado, no a “crear cuenta”.`,
      effort: 'low',
      impact: 'high',
    });
  }
  if (weakActivation) {
    actions.push({
      title: 'Onboarding con un símbolo precargado',
      why: `El ${metrics.activationRate}% de las visitas llega al primer análisis. Elimina la página vacía y abre un activo por defecto.`,
      effort: 'low',
      impact: 'high',
    });
  }
  if (weakRetention) {
    actions.push({
      title: 'Recordatorio semanal por email',
      why: `Solo el ${metrics.returnRate}% vuelve a los 7 días. Un resumen con el catalizador de la semana da una razón para regresar.`,
      effort: 'medium',
      impact: 'medium',
    });
  }
  if (weakPaid) {
    actions.push({
      title: 'Trial contextual después de la primera señal',
      why: 'Ofrecer el trial justo después de una acción de valor convierte mejor que un banner genérico.',
      effort: 'low',
      impact: 'medium',
    });
  }
  if (actions.length === 0) {
    actions.push({
      title: 'Duplicar el canal que ya funciona',
      why: 'El embudo tiene una base sana; el siguiente paso es escalar adquisición sin tocar la experiencia.',
      effort: 'medium',
      impact: 'medium',
    });
    actions.push({
      title: 'Entrevistar a 3 usuarios activos',
      why: 'Descubre la razón real por la que vuelven y conviértela en mensaje de captación.',
      effort: 'low',
      impact: 'medium',
    });
  }

  const headline = metrics.visits === 0
    ? 'Todavía no hay datos: primero necesitamos visitas'
    : lowTraffic
      ? 'Hey: estamos captando poco público'
      : weakSignup
        ? 'Hay visitas, pero pocas inician sesión'
        : weakActivation
          ? 'Los registros no llegan a probar el producto'
          : weakRetention
            ? 'Falta retención: vuelven pocos usuarios'
            : 'El embudo tiene una base sana; toca escalar';

  const severity: InsightSeverity = metrics.visits === 0 || lowTraffic
    ? 'critical'
    : weakSignup || weakActivation || weakRetention
      ? 'watch'
      : 'good';

  const target = weakSignup
    ? 'la conversión visita → sesión'
    : weakActivation
      ? 'la activación hasta el primer análisis'
      : weakRetention
        ? 'el retorno a 7 días'
        : 'el canal de captación';

  return {
    headline,
    severity,
    observations: observations.slice(0, 5),
    actions: actions.slice(0, 3),
    experiment: `Esta semana mide un solo cambio en ${target} y compáralo con la base actual antes de tocar otra cosa.`,
    source: 'rules',
  };
}

export function buildAdminInsightPrompt(metrics: AdminReportMetrics): string {
  const compact = {
    periodoDias: metrics.days,
    visitas: metrics.visits,
    visitasTotales: metrics.totalVisits,
    visitasPorDia: metrics.visitsPerDay,
    sesiones: metrics.signups,
    primerAnalisis: metrics.activated,
    briefing: metrics.briefings,
    tradePicks: metrics.tradePicks,
    retorno7d: metrics.returning,
    tasas: {
      visitaASesion: metrics.signupRate,
      visitaAPrimerAnalisis: metrics.activationRate,
      visitaABriefing: metrics.briefingRate,
      visitaATradePick: metrics.tradePickRate,
      retorno7d: metrics.returnRate,
    },
    mayorFuga: metrics.topDropoff,
    cuentas: metrics.accounts,
    tendencia: metrics.trend.slice(-14),
    mejorasYaImplementadas: COMPLETED_GROWTH_ACTIONS.map((action) => ({
      title: action.title,
      completedAt: action.completedAt,
      evidence: action.evidence,
    })),
  };

  return [
    'Eres un coach de crecimiento de producto para una app de análisis bursátil.',
    'Analiza solo los datos del JSON. No inventes cifras, causas ni usuarios.',
    'Sé directo y útil. Si hay menos de 5 visitas/día, di claramente que estamos captando poco público.',
    'Prioriza acciones concretas para esta semana, no consejos genéricos.',
    'IMPORTANTE: no repitas ni reformules las mejoras que ya están implementadas en mejorasYaImplementadas. Si el problema persiste, propone el SIGUIENTE paso lógico.',
    'Devuelve SOLO JSON válido con esta forma:',
    '{"headline":"...","severity":"critical|watch|good","observations":["..."],"actions":[{"title":"...","why":"...","effort":"low|medium|high","impact":"low|medium|high"}],"experiment":"..."}',
    'Máximo 5 observaciones y 3 acciones. Español, sin markdown.',
    JSON.stringify(compact),
  ].join('\n');
}

export function parseAdminInsights(text: string, model?: string): AdminInsights | null {
  if (!text) return null;
  let payload = text.trim();
  const fence = payload.indexOf('```');
  if (fence >= 0) {
    const rest = payload.slice(fence + 3);
    const newline = rest.indexOf('\n');
    payload = newline >= 0 ? rest.slice(newline + 1) : rest;
  }
  const start = payload.indexOf('{');
  const end = payload.lastIndexOf('}');
  if (start < 0 || end <= start) return null;
  payload = payload.slice(start, end + 1);

  try {
    const raw: any = JSON.parse(payload);
    const headline = typeof raw?.headline === 'string' ? raw.headline.trim() : '';
    if (!headline) return null;

    const severity: InsightSeverity = ['good', 'watch', 'critical'].includes(raw?.severity)
      ? raw.severity
      : 'watch';

    const observations = Array.isArray(raw?.observations)
      ? raw.observations
        .filter((value: unknown): value is string => typeof value === 'string' && value.trim().length > 0)
        .slice(0, 5)
      : [];

    const actions: AdminInsightAction[] = Array.isArray(raw?.actions)
      ? raw.actions
        .map((action: any) => {
          const title = typeof action?.title === 'string' ? action.title.trim() : '';
          if (!title) return null;
          const effort: InsightEffort = ['low', 'medium', 'high'].includes(action?.effort) ? action.effort : 'medium';
          const impact: InsightImpact = ['low', 'medium', 'high'].includes(action?.impact) ? action.impact : 'medium';
          return {
            title,
            why: typeof action?.why === 'string' ? action.why.trim() : '',
            effort,
            impact,
          };
        })
        .filter((action: AdminInsightAction | null): action is AdminInsightAction => action !== null)
        .slice(0, 3)
      : [];

    const experiment = typeof raw?.experiment === 'string' ? raw.experiment.trim() : '';
    if (observations.length === 0 || actions.length === 0) return null;

    return {
      headline,
      severity,
      observations,
      actions,
      experiment: experiment || 'Elige una acción, mide una semana y compara con la base actual.',
      source: 'ai',
      model,
      generatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}
