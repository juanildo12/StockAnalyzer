import { describe, expect, it } from 'vitest';
import type { FunnelSnapshot } from './funnel';
import {
  applyGrowthMemory,
  buildAdminMetrics,
  buildAdminInsightPrompt,
  matchesCompletedGrowthAction,
  parseAdminInsights,
  ruleBasedAdminInsights,
  type AdminAccountCounts,
  type AdminInsights,
} from './report';

const accounts: AdminAccountCounts = { totalUsers: 40, trialActive: 3, paidActive: 2, free: 35 };

function snapshot(overrides: Partial<FunnelSnapshot> = {}): FunnelSnapshot {
  return {
    available: true,
    days: 7,
    trendDays: 7,
    generatedAt: '2026-12-02T10:00:00.000Z',
    steps: [
      { event: 'visit', label: 'Visitas', hint: '', unique: 20, today: 3, pctOfVisit: 100 },
      { event: 'signup', label: 'Sesión iniciada', hint: '', unique: 5, today: 1, pctOfVisit: 25 },
      { event: 'first_analysis', label: 'Primer análisis', hint: '', unique: 2, today: 0, pctOfVisit: 10 },
      { event: 'briefing_view', label: 'Briefing', hint: '', unique: 1, today: 0, pctOfVisit: 5 },
      { event: 'trade_pick_open', label: 'Trade Pick', hint: '', unique: 1, today: 0, pctOfVisit: 5 },
      { event: 'return_7d', label: 'Retorno 7d', hint: '', unique: 1, today: 0, pctOfVisit: 5 },
    ],
    trend: [
      { day: '2026-11-30', counts: { visit: 2, signup: 1, first_analysis: 0, briefing_view: 0, trade_pick_open: 0, return_7d: 0 } },
      { day: '2026-12-01', counts: { visit: 8, signup: 2, first_analysis: 1, briefing_view: 0, trade_pick_open: 1, return_7d: 0 } },
      { day: '2026-12-02', counts: { visit: 10, signup: 2, first_analysis: 1, briefing_view: 1, trade_pick_open: 0, return_7d: 1 } },
    ],
    ...overrides,
  };
}

describe('admin report', () => {
  it('calcula métricas, tasas, tendencia y mayor fuga', () => {
    const metrics = buildAdminMetrics(snapshot(), accounts);
    expect(metrics.visits).toBe(20);
    expect(metrics.signups).toBe(5);
    expect(metrics.activationRate).toBe(10);
    expect(metrics.signupRate).toBe(25);
    expect(metrics.visitsPerDay).toBe(2.9);
    expect(metrics.totalVisits).toBe(20);
    expect(metrics.totalTodayVisits).toBe(3);
    expect(metrics.trend).toHaveLength(3);
    expect(metrics.trend[2].visits).toBe(10);
    expect(metrics.trend[2].visitTotal).toBe(10);
    expect(metrics.topDropoff).toMatchObject({
      fromLabel: 'Visitas',
      toLabel: 'Sesión iniciada',
      conversionPct: 25,
    });
  });

  it('usa las visitas totales (pageviews) cuando están disponibles', () => {
    const base = snapshot();
    const withTotals: FunnelSnapshot = {
      ...base,
      steps: base.steps.map((step) => (step.event === 'visit'
        ? { ...step, total: 80, totalToday: 9 }
        : step)),
      trend: base.trend.map((point) => ({ ...point, totals: { visit: point.counts.visit * 2 } })),
    };
    const metrics = buildAdminMetrics(withTotals, accounts);
    expect(metrics.visits).toBe(20);
    expect(metrics.totalVisits).toBe(80);
    expect(metrics.totalTodayVisits).toBe(9);
    expect(metrics.trend[2].visits).toBe(10);
    expect(metrics.trend[2].visitTotal).toBe(20);
  });

  it('avisa cuando se capta poco público', () => {
    const insights = ruleBasedAdminInsights(buildAdminMetrics(snapshot(), accounts));
    expect(insights.headline).toContain('poco público');
    expect(insights.severity).toBe('critical');
    expect(insights.actions.length).toBeGreaterThan(0);
    expect(insights.source).toBe('rules');
  });

  it('genera un prompt con los datos del embudo y la memoria de mejoras', () => {
    const prompt = buildAdminInsightPrompt(buildAdminMetrics(snapshot(), accounts));
    expect(prompt).toContain('visitas');
    expect(prompt).toContain('"visitas":20');
    expect(prompt).toContain('SOLO JSON');
    expect(prompt).toContain('mejorasYaImplementadas');
    expect(prompt).toContain('Mostrar valor antes del login');
    expect(prompt).toContain('no repitas');
  });

  it('reconoce una sugerencia ya implementada aunque cambie la redacción', () => {
    expect(matchesCompletedGrowthAction('Enseñar un análisis real antes de pedir la cuenta')).not.toBeNull();
    expect(matchesCompletedGrowthAction('Vista previa sin login')).not.toBeNull();
    expect(matchesCompletedGrowthAction('Añadir prueba social junto al CTA')).toBeNull();
  });

  it('elimina acciones ya aplicadas y las sustituye por el siguiente paso', () => {
    const base: AdminInsights = {
      headline: 'Solo el 10% inicia sesión',
      severity: 'watch',
      observations: ['Hay visitas pero poca conversión.'],
      actions: [
        { title: 'Mostrar valor antes del login', why: 'Ya hecho', effort: 'medium', impact: 'high' },
        { title: 'Añadir prueba social junto al CTA', why: 'Reduce fricción', effort: 'low', impact: 'medium' },
      ],
      experiment: 'Mide el CTA',
      source: 'ai',
    };
    const result = applyGrowthMemory(base);
    const titles = result.actions.map((action) => action.title);
    expect(titles).not.toContain('Mostrar valor antes del login');
    expect(titles).toContain('Añadir prueba social junto al CTA');
    expect(result.actions).toHaveLength(3);
    expect(result.memoryApplied).toContain('Mostrar valor antes del login');
  });

  it('no repite la sugerencia ya aplicada en el fallback por reglas', () => {
    const weakSignup = snapshot({
      steps: [
        { event: 'visit', label: 'Visitas', hint: '', unique: 20, today: 3, pctOfVisit: 100 },
        { event: 'signup', label: 'Sesión iniciada', hint: '', unique: 1, today: 0, pctOfVisit: 5 },
        { event: 'first_analysis', label: 'Primer análisis', hint: '', unique: 0, today: 0, pctOfVisit: 0 },
        { event: 'briefing_view', label: 'Briefing', hint: '', unique: 0, today: 0, pctOfVisit: 0 },
        { event: 'trade_pick_open', label: 'Trade Pick', hint: '', unique: 0, today: 0, pctOfVisit: 0 },
        { event: 'return_7d', label: 'Retorno 7d', hint: '', unique: 0, today: 0, pctOfVisit: 0 },
      ],
    });
    const insights = ruleBasedAdminInsights(buildAdminMetrics(weakSignup, accounts));
    const titles = insights.actions.map((action) => action.title);
    expect(titles).not.toContain('Mostrar valor antes del login');
    expect(titles).toContain('Testear el CTA con beneficio concreto');
  });

  it('parsea JSON de IA tolerando markdown y campos extra', () => {
    const insights = parseAdminInsights(`Aquí tienes:\n\`\`\`json
      {
        "headline": "Hay tráfico pero no activación",
        "severity": "watch",
        "observations": ["20 visitas", "2 análisis"],
        "actions": [{"title": "Onboarding", "why": "Acelera el valor", "effort": "low", "impact": "high"}],
        "experiment": "Prueba un símbolo por defecto"
      }
    \`\`\``, 'modelo-test');
    expect(insights).toMatchObject({
      headline: 'Hay tráfico pero no activación',
      severity: 'watch',
      source: 'ai',
      model: 'modelo-test',
    });
    expect(insights?.actions[0].title).toBe('Onboarding');
  });

  it('rechaza respuestas de IA sin observaciones o acciones', () => {
    expect(parseAdminInsights('{"headline":"Hola","observations":[],"actions":[]}')).toBeNull();
    expect(parseAdminInsights('no es json')).toBeNull();
  });
});
