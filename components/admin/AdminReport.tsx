'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { colors as C, font as F, radius as R } from '@/src/utils/webTheme';
import type { FunnelSnapshot } from '@/src/lib/analytics/funnel';
import {
  buildAdminMetrics,
  type AdminAccountCounts,
  type AdminInsightAction,
  type AdminInsights,
  type AdminReportMetrics,
} from '@/src/lib/analytics/report';

const DAY_OPTIONS = [7, 14, 30, 90] as const;

const SEVERITY = {
  critical: { label: 'Atención', color: C.negative, bg: C.negativeBg, border: C.negativeBorder, icon: '⚠️' },
  watch: { label: 'Vigilar', color: C.warning, bg: C.warningBg, border: C.warningBorder, icon: '👀' },
  good: { label: 'Bien', color: C.positive, bg: C.positiveBg, border: C.positiveBorder, icon: '✓' },
} as const;

const EFFORT_LABEL: Record<string, string> = { low: 'Bajo', medium: 'Medio', high: 'Alto' };
const IMPACT_LABEL: Record<string, string> = { low: 'Bajo', medium: 'Medio', high: 'Alto' };

function fmt(value: number): string {
  return new Intl.NumberFormat('es-ES').format(value);
}

function Sparkline({ values, color }: { values: number[]; color: string }) {
  const width = 92;
  const height = 28;
  const max = Math.max(1, ...values);
  if (values.length < 2) return null;
  const points = values.map((value, index) => {
    const x = (index / (values.length - 1)) * width;
    const y = height - (value / max) * (height - 3) - 1.5;
    return `${x.toFixed(2)},${y.toFixed(2)}`;
  }).join(' ');
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} aria-hidden style={{ display: 'block' }}>
      <polyline points={points} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" opacity="0.9" />
    </svg>
  );
}

function KpiCard({ label, value, sub, color, series }: {
  label: string;
  value: string;
  sub: string;
  color: string;
  series?: number[];
}) {
  return (
    <div style={{
      position: 'relative', overflow: 'hidden', minHeight: 124,
      padding: '15px 16px 13px', borderRadius: R.xl,
      background: `linear-gradient(155deg, ${C.bgCard} 0%, ${C.bgElevated} 100%)`,
      border: `1px solid ${C.border}`,
      boxShadow: '0 12px 30px rgba(0,0,0,0.16)',
    }}>
      <div style={{ position: 'absolute', inset: '0 0 auto 0', height: 2, background: color, opacity: 0.9 }} />
      <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: C.textMuted }}>{label}</div>
      <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10, marginTop: 7 }}>
        <div>
          <div style={{ color: C.textPrimary, fontSize: 28, lineHeight: 1, fontWeight: 800, fontFamily: F.mono }}>{value}</div>
          <div style={{ marginTop: 7, color: C.textSecondary, fontSize: 11.5 }}>{sub}</div>
        </div>
        {series && <Sparkline values={series} color={color} />}
      </div>
    </div>
  );
}

function TrendChart({ metrics }: { metrics: AdminReportMetrics }) {
  const gradientId = useId().replace(/:/g, '');
  const points = metrics.trend;
  const W = 720;
  const H = 230;
  const pad = { left: 38, right: 14, top: 16, bottom: 30 };
  const max = Math.max(1, ...points.flatMap((point) => [point.visits, point.signups, point.activated]));
  const x = (index: number) => pad.left + (index / Math.max(1, points.length - 1)) * (W - pad.left - pad.right);
  const y = (value: number) => pad.top + (1 - value / max) * (H - pad.top - pad.bottom);
  const line = (key: 'visits' | 'signups' | 'activated') => points
    .map((point, index) => `${index === 0 ? 'M' : 'L'} ${x(index).toFixed(2)} ${y(point[key]).toFixed(2)}`)
    .join(' ');
  const area = `${line('visits')} L ${x(points.length - 1)} ${H - pad.bottom} L ${x(0)} ${H - pad.bottom} Z`;
  const labelEvery = Math.max(1, Math.ceil(points.length / 7));

  return (
    <div style={{ width: '100%', overflow: 'hidden' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginBottom: 4 }}>
        {[
          { label: 'Visitas', color: C.accentLight },
          { label: 'Sesiones', color: C.info },
          { label: 'Activados', color: C.positive },
        ].map((item) => (
          <span key={item.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: C.textSecondary }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: item.color }} />
            {item.label}
          </span>
        ))}
        <span style={{ marginLeft: 'auto', color: C.textMuted, fontSize: 10.5 }}>Últimos {metrics.trendDays} días</span>
      </div>
      {points.length === 0 ? (
        <div style={{ height: 180, display: 'grid', placeItems: 'center', color: C.textMuted, fontSize: 13 }}>
          Sin eventos diarios todavía.
        </div>
      ) : (
        <svg viewBox={`0 0 ${W} ${H}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label="Tendencia diaria del embudo">
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={C.accent} stopOpacity="0.32" />
              <stop offset="100%" stopColor={C.accent} stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0, 0.5, 1].map((ratio) => {
            const gy = pad.top + ratio * (H - pad.top - pad.bottom);
            return (
              <g key={ratio}>
                <line x1={pad.left} x2={W - pad.right} y1={gy} y2={gy} stroke={C.border} strokeDasharray="3 5" />
                <text x={pad.left - 8} y={gy + 3.5} textAnchor="end" fontSize="9.5" fill={C.textMuted}>
                  {Math.round(max * (1 - ratio))}
                </text>
              </g>
            );
          })}
          <path d={area} fill={`url(#${gradientId})`} />
          <path d={line('visits')} fill="none" stroke={C.accentLight} strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          <path d={line('signups')} fill="none" stroke={C.info} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" opacity="0.95" />
          <path d={line('activated')} fill="none" stroke={C.positive} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" opacity="0.9" />
          {points.map((point, index) => (
            index % labelEvery === 0 || index === points.length - 1 ? (
              <text key={point.day} x={x(index)} y={H - 9} textAnchor="middle" fontSize="9.5" fill={C.textMuted}>
                {new Date(`${point.day}T00:00:00Z`).toLocaleDateString('es-ES', { day: '2-digit', month: 'short', timeZone: 'UTC' })}
              </text>
            ) : null
          ))}
        </svg>
      )}
    </div>
  );
}

function OverviewCard({ metrics }: { metrics: AdminReportMetrics }) {
  const total = Math.max(1, metrics.accounts.totalUsers);
  const paid = (metrics.accounts.paidActive / total) * 100;
  const trial = (metrics.accounts.trialActive / total) * 100;
  const free = Math.max(0, 100 - paid - trial);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, height: '100%' }}>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {[
          { label: 'Hoy', value: fmt(metrics.totalTodayVisits), sub: `${fmt(metrics.todayVisits)} únicos` },
          { label: 'Sesiones hoy', value: fmt(metrics.todaySignups), sub: 'logins' },
          { label: 'Activados hoy', value: fmt(metrics.todayActivated), sub: 'primer análisis' },
          { label: 'Retorno 7d', value: `${metrics.returnRate}%`, sub: `${fmt(metrics.returning)} usuarios` },
        ].map((item) => (
          <div key={item.label} style={{ padding: '10px 11px', borderRadius: R.lg, background: C.bg, border: `1px solid ${C.border}` }}>
            <div style={{ fontSize: 10, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '.04em' }}>{item.label}</div>
            <div style={{ marginTop: 4, fontSize: 19, fontWeight: 800, color: C.textPrimary, fontFamily: F.mono }}>{item.value}</div>
            <div style={{ fontSize: 10.5, color: C.textMuted }}>{item.sub}</div>
          </div>
        ))}
      </div>

      <div style={{ padding: '11px 12px', borderRadius: R.lg, background: C.bg, border: `1px solid ${C.border}` }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
          <span style={{ fontSize: 11, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '.04em' }}>Cuentas</span>
          <span style={{ fontSize: 11, color: C.textSecondary }}>{fmt(metrics.accounts.totalUsers)} total</span>
        </div>
        <div style={{ height: 8, borderRadius: R.full, overflow: 'hidden', display: 'flex', background: C.bgElevated }}>
          <div style={{ width: `${paid}%`, background: C.positive }} />
          <div style={{ width: `${trial}%`, background: C.warning }} />
          <div style={{ width: `${free}%`, background: C.borderHover }} />
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 8, fontSize: 10.5, color: C.textSecondary }}>
          <span style={{ color: C.positive }}>{fmt(metrics.accounts.paidActive)} pago</span>
          <span style={{ color: C.warning }}>{fmt(metrics.accounts.trialActive)} trial</span>
          <span>{fmt(metrics.accounts.free)} free</span>
        </div>
      </div>

      <div style={{ marginTop: 'auto', padding: '11px 12px', borderRadius: R.lg, background: C.warningBg, border: `1px solid ${C.warningBorder}` }}>
        <div style={{ fontSize: 10.5, color: C.warning, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '.04em' }}>Mayor fuga</div>
        {metrics.topDropoff ? (
          <>
            <div style={{ marginTop: 4, fontSize: 12.5, color: C.textPrimary, fontWeight: 700 }}>
              {metrics.topDropoff.fromLabel} → {metrics.topDropoff.toLabel}
            </div>
            <div style={{ marginTop: 2, fontSize: 11, color: C.textSecondary }}>
              {metrics.topDropoff.conversionPct}% de conversión · {fmt(metrics.topDropoff.lostUnique)} se pierden
            </div>
          </>
        ) : (
          <div style={{ marginTop: 4, fontSize: 12, color: C.textMuted }}>Sin datos suficientes.</div>
        )}
      </div>
    </div>
  );
}

function FunnelRows({ funnel }: { funnel: FunnelSnapshot }) {
  const max = Math.max(1, ...funnel.steps.map((step) => step.unique));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
      {funnel.steps.map((step, index) => {
        const previous = index > 0 ? funnel.steps[index - 1].unique : null;
        const conversion = previous !== null && previous > 0 ? (step.unique / previous) * 100 : null;
        const width = Math.max(step.unique > 0 ? 2 : 0, (step.unique / max) * 100);
        return (
          <div key={step.event}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9, flexWrap: 'wrap', marginBottom: 6 }}>
              <span style={{
                width: 22, height: 22, borderRadius: R.full, display: 'grid', placeItems: 'center',
                background: C.accent12, border: `1px solid ${C.accentBorder}`,
                color: C.accentLight, fontSize: 10.5, fontWeight: 800, fontFamily: F.mono,
              }}>
                {index + 1}
              </span>
              <span style={{ color: C.textPrimary, fontSize: 13, fontWeight: 700 }}>{step.label}</span>
              <span style={{ color: C.textMuted, fontSize: 11.5 }}>{step.hint}</span>
              <span style={{ marginLeft: 'auto', color: C.textSecondary, fontSize: 12 }}>
                <strong style={{ color: C.textPrimary, fontFamily: F.mono }}>{fmt(step.unique)}</strong> únicos
                {step.total !== undefined && (
                  <span style={{ color: C.textMuted }}> · {fmt(step.total)} visitas</span>
                )}
                {step.today > 0 && <span style={{ color: C.textMuted }}> · hoy {fmt(step.today)}</span>}
              </span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
              <div style={{ flex: 1, height: 10, borderRadius: R.full, background: C.bg, border: `1px solid ${C.border}`, overflow: 'hidden' }}>
                <div style={{
                  width: `${width}%`, height: '100%', borderRadius: R.full,
                  background: index === 0 ? C.gradientPrimary : `linear-gradient(90deg, ${C.accent} 0%, ${C.info} 100%)`,
                  opacity: index === 0 ? 1 : Math.max(0.45, 1 - index * 0.09),
                }} />
              </div>
              <span style={{ minWidth: 48, textAlign: 'right', color: C.accentLight, fontSize: 11.5, fontWeight: 700, fontFamily: F.mono }}>
                {step.pctOfVisit}%
              </span>
              {conversion !== null && (
                <span style={{
                  minWidth: 58, textAlign: 'center', padding: '2px 6px', borderRadius: R.full,
                  color: conversion < 50 ? C.negative : C.positive,
                  background: conversion < 50 ? C.negativeBg : C.positiveBg,
                  border: `1px solid ${conversion < 50 ? C.negativeBorder : C.positiveBorder}`,
                  fontSize: 10, fontWeight: 700,
                }}>
                  {Math.round(conversion)}% paso
                </span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function ActionCard({ action }: { action: AdminInsightAction }) {
  return (
    <div style={{
      padding: '11px 12px', borderRadius: R.lg, background: C.bg,
      border: `1px solid ${C.border}`, display: 'flex', flexDirection: 'column', gap: 6,
    }}>
      <div style={{ color: C.textPrimary, fontSize: 12.5, fontWeight: 800, lineHeight: 1.25 }}>{action.title}</div>
      {action.why && <div style={{ color: C.textSecondary, fontSize: 11.5, lineHeight: 1.45 }}>{action.why}</div>}
      <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', marginTop: 'auto', paddingTop: 4 }}>
        <span style={{ padding: '2px 6px', borderRadius: R.full, background: C.bgElevated, color: C.textMuted, fontSize: 9.5, fontWeight: 700 }}>
          esfuerzo {EFFORT_LABEL[action.effort] ?? action.effort}
        </span>
        <span style={{ padding: '2px 6px', borderRadius: R.full, background: C.accent12, color: C.accentLight, fontSize: 9.5, fontWeight: 700 }}>
          impacto {IMPACT_LABEL[action.impact] ?? action.impact}
        </span>
      </div>
    </div>
  );
}

function AiInsightsCard({ metrics, insights, loading, error, onRefresh }: {
  metrics: AdminReportMetrics;
  insights: AdminInsights | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}) {
  const severity = SEVERITY[insights?.severity ?? 'watch'];

  return (
    <section style={{
      position: 'relative', overflow: 'hidden',
      padding: '20px 21px', borderRadius: 22,
      background: `radial-gradient(900px 220px at 0% 0%, ${C.accent}1a, transparent 62%), linear-gradient(145deg, ${C.bgCard} 0%, ${C.bgElevated} 100%)`,
      border: `1px solid ${C.accentBorder}`,
      boxShadow: `0 16px 44px ${C.accent}0d`,
    }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 14, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: 6,
            padding: '4px 10px', borderRadius: R.full,
            background: C.accent12, border: `1px solid ${C.accentBorder}`,
            color: C.accentLight, fontSize: 10.5, fontWeight: 800, letterSpacing: '.05em',
          }}>
            ✦ IA GROWTH COACH
          </span>
          <span style={{ color: C.textMuted, fontSize: 10.5 }}>
            {insights?.source === 'ai' ? `IA${insights.model ? ` · ${insights.model}` : ''}` : 'Reglas locales · sin coste'}
          </span>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          style={{
            padding: '6px 10px', borderRadius: 9, cursor: loading ? 'wait' : 'pointer',
            background: C.bg, border: `1px solid ${C.border}`, color: C.textSecondary,
            fontSize: 11, opacity: loading ? 0.55 : 1,
          }}
        >
          {loading ? 'Analizando…' : '↻ Regenerar'}
        </button>
      </div>

      {loading && !insights && (
        <div style={{ marginTop: 18, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div style={{ width: '58%', height: 24, borderRadius: 8, background: C.bgElevated, opacity: 0.8 }} />
          <div style={{ width: '90%', height: 12, borderRadius: 6, background: C.bgElevated, opacity: 0.55 }} />
          <div style={{ width: '74%', height: 12, borderRadius: 6, background: C.bgElevated, opacity: 0.45 }} />
        </div>
      )}

      {error && !insights && (
        <p style={{ margin: '16px 0 0', color: C.negative, fontSize: 13 }}>{error}</p>
      )}

      {insights && (
        <>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10, marginTop: 14, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, color: C.textPrimary, fontSize: 21, lineHeight: 1.2, fontWeight: 800, letterSpacing: '-.02em', flex: '1 1 320px' }}>
              {insights.headline}
            </h3>
            <span style={{
              padding: '4px 9px', borderRadius: R.full, color: severity.color,
              background: severity.bg, border: `1px solid ${severity.border}`,
              fontSize: 10.5, fontWeight: 800, whiteSpace: 'nowrap',
            }}>
              {severity.icon} {severity.label}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14, marginTop: 15, alignItems: 'start' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              {insights.observations.map((observation, index) => (
                <div key={index} style={{ display: 'flex', gap: 8, color: C.textSecondary, fontSize: 12, lineHeight: 1.45 }}>
                  <span style={{ color: C.accentLight, marginTop: 1 }}>›</span>
                  <span>{observation}</span>
                </div>
              ))}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 8 }}>
              {insights.actions.map((action, index) => <ActionCard key={index} action={action} />)}
            </div>
          </div>

          <div style={{
            marginTop: 14, padding: '10px 12px', borderRadius: R.lg,
            background: C.accent06, border: `1px solid ${C.accentBorder}`,
            color: C.textSecondary, fontSize: 11.5, lineHeight: 1.45,
          }}>
            <strong style={{ color: C.accentLight }}>Experimento de la semana:</strong> {insights.experiment}
          </div>
        </>
      )}

      {!loading && !insights && !error && (
        <p style={{ margin: '16px 0 0', color: C.textMuted, fontSize: 13 }}>
          El coach analizará {fmt(metrics.visits)} visitas y {fmt(metrics.signups)} sesiones del periodo.
        </p>
      )}

      {insights?.memoryApplied?.length ? (
        <div style={{ marginTop: 8, color: C.textMuted, fontSize: 9.5, lineHeight: 1.45 }}>
          Memoria: no repite {insights.memoryApplied.length} mejora{insights.memoryApplied.length === 1 ? '' : 's'} ya aplicada{insights.memoryApplied.length === 1 ? '' : 's'} · {insights.memoryApplied.join(' · ')}
        </div>
      ) : null}

      <div style={{ marginTop: 11, color: C.textMuted, fontSize: 9.5, lineHeight: 1.4 }}>
        Sugerencias basadas en los datos del embudo. No son garantías de resultado.
      </div>
    </section>
  );
}

export default function AdminReport({
  funnel, accounts, days, loading, error, onDaysChange, onRefresh,
}: {
  funnel: FunnelSnapshot | null;
  accounts: AdminAccountCounts;
  days: number;
  loading: boolean;
  error: string | null;
  onDaysChange: (days: number) => void;
  onRefresh: () => void;
}) {
  const metrics = useMemo(() => funnel ? buildAdminMetrics(funnel, accounts) : null, [funnel, accounts]);
  const [insights, setInsights] = useState<AdminInsights | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);
  const [insightsNonce, setInsightsNonce] = useState(0);
  const forceRefreshRef = useRef(false);

  useEffect(() => {
    if (!funnel?.available) {
      setInsights(null);
      return;
    }
    let cancelled = false;
    const forceRefresh = forceRefreshRef.current;
    forceRefreshRef.current = false;
    setInsightsLoading(true);
    setInsightsError(null);
    fetch(`/api/v1/admin/insights?days=${days}${forceRefresh ? '&refresh=1' : ''}`)
      .then(async (res) => {
        const data = await res.json().catch(() => null);
        if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
        return data;
      })
      .then((data) => {
        if (!cancelled) setInsights(data?.insights ?? null);
      })
      .catch((err) => {
        if (!cancelled) setInsightsError(err?.message || 'No se pudo cargar el análisis IA.');
      })
      .finally(() => {
        if (!cancelled) setInsightsLoading(false);
      });
    return () => { cancelled = true; };
  }, [days, funnel?.available, insightsNonce]);

  if (!metrics) {
    return (
      <section style={{ padding: 20, borderRadius: 20, background: C.bgElevated, border: `1px solid ${C.border}`, color: C.textMuted, fontSize: 13 }}>
        {loading ? 'Cargando reporte…' : 'Sin datos de embudo todavía.'}
      </section>
    );
  }

  const kpis = [
    {
      label: 'Visitantes únicos', value: fmt(metrics.visits),
      sub: `${metrics.visitsPerDay}/día · hoy ${fmt(metrics.todayVisits)}`,
      color: C.accentLight, series: metrics.trend.map((point) => point.visits),
    },
    {
      label: 'Visitas totales', value: fmt(metrics.totalVisits),
      sub: `${metrics.totalVisitsPerDay}/día · hoy ${fmt(metrics.totalTodayVisits)}`,
      color: C.accent, series: metrics.trend.map((point) => point.visitTotal),
    },
    {
      label: 'Sesiones', value: fmt(metrics.signups),
      sub: `${metrics.signupRate}% de las visitas`,
      color: C.info, series: metrics.trend.map((point) => point.signups),
    },
    {
      label: 'Activación', value: fmt(metrics.activated),
      sub: `${metrics.activationRate}% de las visitas`,
      color: C.positive, series: metrics.trend.map((point) => point.activated),
    },
    {
      label: 'Retención 7d', value: fmt(metrics.returning),
      sub: `${metrics.returnRate}% de las visitas`,
      color: C.warning, series: metrics.trend.map((point) => point.returning),
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
        <div>
          <div style={{ color: C.textMuted, fontSize: 10.5, fontWeight: 800, letterSpacing: '.12em', textTransform: 'uppercase' }}>Product analytics</div>
          <h2 style={{ margin: '3px 0 0', color: C.textPrimary, fontSize: 22, fontWeight: 800, letterSpacing: '-.02em' }}>Reporte de crecimiento</h2>
          <div style={{ marginTop: 3, color: C.textMuted, fontSize: 11.5 }}>
            {funnel?.generatedAt ? `Actualizado ${new Date(funnel.generatedAt).toLocaleString('es-ES')}` : 'Sin datos'}
            {funnel?.trendDays ? ` · tendencia ${funnel.trendDays}d` : ''}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', padding: 3, borderRadius: R.lg, background: C.bgElevated, border: `1px solid ${C.border}` }}>
            {DAY_OPTIONS.map((option) => (
              <button
                key={option}
                onClick={() => onDaysChange(option)}
                style={{
                  padding: '6px 10px', borderRadius: 8, border: 'none', cursor: 'pointer',
                  background: days === option ? C.bgCard : 'transparent',
                  color: days === option ? C.textPrimary : C.textMuted,
                  fontSize: 11, fontWeight: days === option ? 800 : 600,
                  boxShadow: days === option ? '0 2px 8px rgba(0,0,0,0.18)' : 'none',
                }}
              >
                {option}d
              </button>
            ))}
          </div>
          <button
            onClick={onRefresh}
            disabled={loading}
            style={{
              padding: '7px 11px', borderRadius: 9, cursor: loading ? 'wait' : 'pointer',
              background: C.bgCard, border: `1px solid ${C.border}`, color: C.textSecondary,
              fontSize: 11.5, opacity: loading ? 0.55 : 1,
            }}
          >
            {loading ? 'Actualizando…' : '↻ Actualizar'}
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: '10px 12px', borderRadius: R.lg, background: C.negativeBg, border: `1px solid ${C.negativeBorder}`, color: C.negative, fontSize: 12.5 }}>
          {error}
        </div>
      )}

      {funnel && !funnel.available && (
        <div style={{ padding: '10px 12px', borderRadius: R.lg, background: C.warningBg, border: `1px solid ${C.warningBorder}`, color: C.warning, fontSize: 12.5 }}>
          Redis no está configurado en este entorno. El embudo se activará en producción.
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
        {kpis.map((kpi) => <KpiCard key={kpi.label} {...kpi} />)}
      </div>

      <AiInsightsCard
        metrics={metrics}
        insights={insights}
        loading={insightsLoading}
        error={insightsError}
        onRefresh={() => {
          forceRefreshRef.current = true;
          setInsightsNonce((value) => value + 1);
        }}
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 14, alignItems: 'stretch' }}>
        <section style={{ padding: '16px 17px', borderRadius: R.xl, background: C.bgCard, border: `1px solid ${C.border}` }}>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginBottom: 8 }}>
            <h3 style={{ margin: 0, color: C.textPrimary, fontSize: 15, fontWeight: 800 }}>Tráfico y conversión</h3>
            <span style={{ color: C.textMuted, fontSize: 10.5 }}>únicos / día</span>
          </div>
          <TrendChart metrics={metrics} />
        </section>
        <section style={{ padding: '16px 17px', borderRadius: R.xl, background: C.bgCard, border: `1px solid ${C.border}` }}>
          <h3 style={{ margin: '0 0 10px', color: C.textPrimary, fontSize: 15, fontWeight: 800 }}>Pulso del periodo</h3>
          <OverviewCard metrics={metrics} />
        </section>
      </div>

      <section style={{ padding: '17px 18px', borderRadius: R.xl, background: C.bgCard, border: `1px solid ${C.border}` }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
          <div>
            <h3 style={{ margin: 0, color: C.textPrimary, fontSize: 15, fontWeight: 800 }}>Embudo de activación</h3>
            <p style={{ margin: '2px 0 0', color: C.textMuted, fontSize: 11.5 }}>Porcentaje sobre visitas totales del periodo y conversión entre etapas.</p>
          </div>
          <span style={{ color: C.textMuted, fontSize: 10.5 }}>{fmt(metrics.visits)} visitas base</span>
        </div>
        {funnel && <FunnelRows funnel={funnel} />}
      </section>
    </div>
  );
}
