'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { colors as C, radius as R, font as F, spacing as S } from '@/src/utils/webTheme';

// ── Tipos espejo del motor puro (src/lib/market/insights.ts) ─────────────────

interface InsightEvidence {
  label: string;
  value: string;
  detail?: string;
  source: string;
  asOf: string | null;
}

interface InsightVersion {
  id: 'institutional' | 'provocative' | 'educational';
  label: string;
  text: string;
}

interface MarketInsight {
  id: string;
  theme: string;
  dimension: string;
  title: string;
  headline: string;
  observation: string;
  interpretation: string;
  takeaway: string;
  cta: string;
  xPost: string;
  versions: InsightVersion[];
  evidence: InsightEvidence[];
  confidence: 'high' | 'medium' | 'low';
  confidenceScore: number;
  significance: number;
  limitations: string[];
  instruments: string[];
  asOf: string;
  source: string;
  dataQuality: string;
}

interface MarketObservation {
  id: string;
  dimension: string;
  label: string;
  value: string;
  detail?: string;
  source: string;
  asOf: string | null;
  quality: 'good' | 'partial' | 'unavailable';
}

interface MarketAnalysisResponse {
  asOf: string;
  generatedAt: string;
  regime: 'risk-on' | 'risk-off' | 'mixed' | 'unknown';
  dataQuality: number;
  dataQualityLabel: string;
  observations: MarketObservation[];
  insights: MarketInsight[];
  topInsightId: string | null;
  notes: string[];
  warnings: string[];
  limitations: string[];
  sources: string[];
  seed: number;
  cachedSnapshot: boolean;
  updatedAt: string;
  snapshotAsOf?: string;
  pulse?: unknown;
  error?: string;
  detail?: string;
}

interface HistoryItem {
  id: string;
  theme: string;
  at: string;
  xPost: string;
}

const HISTORY_KEY = 'market-insights:history:v1';

const REGIME_META: Record<string, { label: string; color: string }> = {
  'risk-on': { label: 'Risk-on', color: '#22c55e' },
  'risk-off': { label: 'Risk-off', color: '#ef4444' },
  mixed: { label: 'Mixto', color: '#eab308' },
  unknown: { label: 'Sin datos', color: C.textMuted },
};

const CONFIDENCE_META: Record<string, { label: string; color: string }> = {
  high: { label: 'Confianza alta', color: '#22c55e' },
  medium: { label: 'Confianza media', color: '#eab308' },
  low: { label: 'Confianza baja', color: '#ef4444' },
};

const QUALITY_META: Record<string, { label: string; color: string }> = {
  good: { label: 'Datos buenos', color: '#22c55e' },
  partial: { label: 'Datos parciales', color: '#eab308' },
  limited: { label: 'Datos limitados', color: '#ef4444' },
};

const DIMENSION_LABEL: Record<string, string> = {
  breadth: 'Amplitud',
  sectors: 'Sectores',
  volatility: 'Volatilidad',
  options: 'Opciones',
  'price-action': 'Acción del precio',
  'risk-regime': 'Régimen de riesgo',
  sentiment: 'Sentimiento',
};

function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  try {
    const d = iso.length <= 10 ? new Date(`${iso}T00:00:00Z`) : new Date(iso);
    return d.toLocaleString('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: iso.length > 10 ? '2-digit' : undefined,
      minute: iso.length > 10 ? '2-digit' : undefined,
      timeZone: iso.length <= 10 ? 'UTC' : undefined,
    });
  } catch {
    return iso;
  }
}

function loadHistory(): HistoryItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x: any) => x && x.xPost) : [];
  } catch {
    return [];
  }
}

function saveHistory(items: HistoryItem[]) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(HISTORY_KEY, JSON.stringify(items.slice(0, 20)));
  } catch {
    /* ignore quota errors */
  }
}

function Pill({ text, color }: { text: string; color: string }) {
  return (
    <span
      style={{
        fontSize: 10,
        fontWeight: 800,
        letterSpacing: '0.02em',
        padding: '3px 9px',
        borderRadius: R.full,
        background: `${color}22`,
        color,
        border: `1px solid ${color}55`,
        whiteSpace: 'nowrap',
      }}
    >
      {text}
    </span>
  );
}

function SectionTitle({ title, hint }: { title: string; hint?: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: S.sm, marginBottom: S.sm }}>
      <h2 style={{ fontSize: F.sizeLg, fontWeight: 800, color: C.textPrimary, margin: 0 }}>{title}</h2>
      {hint && <span style={{ fontSize: F.sizeXs, color: C.textMuted }}>{hint}</span>}
    </div>
  );
}

export default function MarketInsightsView() {
  const [data, setData] = useState<MarketAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [regenerating, setRegenerating] = useState(false);
  const [error, setError] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [versionId, setVersionId] = useState<InsightVersion['id']>('institutional');
  const [copied, setCopied] = useState('');
  const [history, setHistory] = useState<HistoryItem[]>([]);

  useEffect(() => { setHistory(loadHistory()); }, []);

  const load = useCallback(async (force = false) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/market-insights${force ? '?force=1' : ''}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'No se pudo cargar el análisis');
      setData(json);
      setSelectedId(prev => (prev && json.insights?.some((i: MarketInsight) => i.id === prev))
        ? prev
        : json.topInsightId ?? json.insights?.[0]?.id ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error de red');
    } finally {
      setLoading(false);
    }
  }, []);

  const regenerate = useCallback(async () => {
    setRegenerating(true);
    setError('');
    try {
      const res = await fetch(`/api/market-insights?seed=${Date.now()}`, { cache: 'no-store' });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'No se pudo regenerar');
      setData(json);
      setSelectedId(prev => (prev && json.insights?.some((i: MarketInsight) => i.id === prev))
        ? prev
        : json.topInsightId ?? json.insights?.[0]?.id ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error de red');
    } finally {
      setRegenerating(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const selected = useMemo(() => {
    if (!data) return null;
    return data.insights.find(i => i.id === selectedId) ?? data.insights[0] ?? null;
  }, [data, selectedId]);

  const version = useMemo(() => {
    if (!selected) return null;
    return selected.versions.find(v => v.id === versionId) ?? selected.versions[0] ?? null;
  }, [selected, versionId]);

  const top = useMemo(() => {
    if (!data) return null;
    return data.insights.find(i => i.id === data.topInsightId) ?? data.insights[0] ?? null;
  }, [data]);

  const copyText = useCallback(async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      window.setTimeout(() => setCopied(''), 1600);
    } catch {
      setCopied('');
    }
  }, []);

  const saveToHistory = useCallback((insight: MarketInsight) => {
    const item: HistoryItem = {
      id: `${insight.id}-${Date.now()}`,
      theme: insight.title,
      at: new Date().toISOString(),
      xPost: insight.xPost,
    };
    const next = [item, ...loadHistory()].slice(0, 20);
    setHistory(next);
    saveHistory(next);
  }, []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    saveHistory([]);
  }, []);

  const regime = REGIME_META[data?.regime ?? 'unknown'] ?? REGIME_META.unknown;
  const quality = QUALITY_META[data?.dataQualityLabel ?? 'limited'] ?? QUALITY_META.limited;

  return (
    <div style={{ maxWidth: 1120, margin: '0 auto', padding: '4px 0 48px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: S.md, flexWrap: 'wrap', marginBottom: S.lg }}>
        <div style={{ flex: '1 1 360px' }}>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: C.textPrimary, margin: 0 }}>Market Insights</h1>
          <p style={{ color: C.textSecondary, fontSize: F.sizeSm, margin: '4px 0 0', lineHeight: 1.5 }}>
            Lecturas del comportamiento real del mercado: divergencias de índices, amplitud, rotación sectorial,
            volatilidad, opciones y crédito. Observación, interpretación y evidencia, con sus limitaciones.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: S.sm, flexWrap: 'wrap' }}>
          {data && (
            <span style={{ fontSize: F.sizeXs, color: C.textMuted }}>
              Datos al {fmtDate(data.snapshotAsOf || data.asOf)}
            </span>
          )}
          <button
            onClick={regenerate}
            disabled={loading || regenerating}
            style={{
              padding: '7px 13px', borderRadius: R.md, border: `1px solid ${C.accentBorder ?? C.border}`,
              background: C.accent + '14', color: C.accent, fontSize: F.sizeXs, fontWeight: 700,
              cursor: loading || regenerating ? 'default' : 'pointer', opacity: loading || regenerating ? 0.6 : 1,
            }}
          >
            {regenerating ? 'Regenerando…' : '⟳ Regenerar texto'}
          </button>
          <button
            onClick={() => load(true)}
            disabled={loading}
            style={{
              padding: '7px 13px', borderRadius: R.md, border: `1px solid ${C.border}`,
              background: 'transparent', color: C.textSecondary, fontSize: F.sizeXs, fontWeight: 600,
              cursor: loading ? 'default' : 'pointer', opacity: loading ? 0.6 : 1,
            }}
          >
            {loading ? 'Actualizando…' : '↻ Actualizar datos'}
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: S.md, borderRadius: R.md, border: `1px solid ${C.negative}44`, background: C.negative + '11', color: C.negative, fontSize: F.sizeSm, marginBottom: S.md }}>
          {error}
        </div>
      )}

      {!data && loading && (
        <div style={{ padding: 48, textAlign: 'center', color: C.textMuted, fontSize: F.sizeSm }}>
          Construyendo el snapshot de mercado (índices, sectores, opciones, sentimiento)…
        </div>
      )}

      {data && (
        <>
          <div style={{ display: 'flex', gap: S.sm, flexWrap: 'wrap', alignItems: 'center', marginBottom: S.md }}>
            <Pill text={`Régimen: ${regime.label}`} color={regime.color} />
            <Pill text={quality.label} color={quality.color} />
            <Pill text={`Calidad ${data.dataQuality}/100`} color={quality.color} />
            <Pill text={`${data.insights.length} señales`} color={C.accent} />
            {data.cachedSnapshot && <Pill text="Snapshot en caché" color={C.textMuted} />}
            <span style={{ fontSize: F.sizeXs, color: C.textMuted }}>Generado {fmtDate(data.generatedAt)}</span>
          </div>

          {data.warnings.length > 0 && (
            <div style={{ padding: '8px 12px', borderRadius: R.md, border: `1px solid ${C.warning}44`, background: C.warning + '11', color: C.warning, fontSize: F.sizeXs, marginBottom: S.md, lineHeight: 1.5 }}>
              {data.warnings.join(' · ')}
            </div>
          )}

          {data.insights.length === 0 && (
            <div style={{ padding: S.md, borderRadius: R.md, border: `1px solid ${C.border}`, background: C.bgElevated, color: C.textSecondary, fontSize: F.sizeSm }}>
              No se detectaron divergencias suficientemente significativas con los datos disponibles.
              {data.notes.length > 0 ? ` ${data.notes.join(' ')}` : ''}
            </div>
          )}

          {top && (
            <div style={{
              border: `1px solid ${C.accentBorder ?? C.border}`, borderRadius: R.lg,
              background: C.gradientHero ?? C.bgCard, padding: S.lg, marginBottom: S.lg,
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: S.sm, flexWrap: 'wrap', alignItems: 'center', marginBottom: S.sm }}>
                <div style={{ display: 'flex', gap: S.sm, flexWrap: 'wrap', alignItems: 'center' }}>
                  <Pill text="Insight principal" color={C.accent} />
                  <Pill text={DIMENSION_LABEL[top.dimension] ?? top.dimension} color={C.info} />
                  <Pill text={CONFIDENCE_META[top.confidence].label} color={CONFIDENCE_META[top.confidence].color} />
                  <Pill text={`Significancia ${top.significance}`} color={C.textSecondary} />
                </div>
                <span style={{ fontSize: F.sizeXs, color: C.textMuted }}>{top.asOf}</span>
              </div>

              <h2 style={{ fontSize: 24, fontWeight: 900, color: C.textPrimary, margin: '4px 0 12px', lineHeight: 1.2 }}>
                {top.headline}
              </h2>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: S.md, marginBottom: S.md }}>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', color: C.textMuted, textTransform: 'uppercase', marginBottom: 4 }}>Observación</div>
                  <p style={{ margin: 0, fontSize: F.sizeBase, color: C.textPrimary, lineHeight: 1.55 }}>{top.observation}</p>
                </div>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', color: C.textMuted, textTransform: 'uppercase', marginBottom: 4 }}>Interpretación</div>
                  <p style={{ margin: 0, fontSize: F.sizeBase, color: C.textSecondary, lineHeight: 1.55 }}>{top.interpretation}</p>
                </div>
                <div>
                  <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '0.06em', color: C.textMuted, textTransform: 'uppercase', marginBottom: 4 }}>Lectura</div>
                  <p style={{ margin: 0, fontSize: F.sizeBase, color: C.textPrimary, fontWeight: 600, lineHeight: 1.55 }}>{top.takeaway}</p>
                </div>
              </div>

              <div style={{ border: `1px solid ${C.border}`, borderRadius: R.md, background: C.bgBase ?? C.bgInput, padding: S.md }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: S.sm, marginBottom: S.sm }}>
                  <span style={{ fontSize: F.sizeXs, fontWeight: 800, color: C.textSecondary }}>Post para X</span>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      onClick={() => copyText(top.xPost, `top-${top.id}`)}
                      style={{ padding: '4px 10px', borderRadius: R.sm, border: `1px solid ${C.border}`, background: 'transparent', color: C.textSecondary, fontSize: F.sizeXs, fontWeight: 600, cursor: 'pointer' }}
                    >
                      {copied === `top-${top.id}` ? '✓ Copiado' : 'Copiar'}
                    </button>
                    <a
                      href={`https://x.com/intent/tweet?text=${encodeURIComponent(top.xPost)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{ padding: '4px 10px', borderRadius: R.sm, border: `1px solid ${C.accentBorder ?? C.border}`, background: C.accent + '14', color: C.accent, fontSize: F.sizeXs, fontWeight: 700, textDecoration: 'none' }}
                    >
                      Publicar en X
                    </a>
                    <button
                      onClick={() => saveToHistory(top)}
                      style={{ padding: '4px 10px', borderRadius: R.sm, border: `1px solid ${C.border}`, background: 'transparent', color: C.textSecondary, fontSize: F.sizeXs, fontWeight: 600, cursor: 'pointer' }}
                    >
                      Guardar
                    </button>
                  </div>
                </div>
                <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: F.family, fontSize: F.sizeSm, color: C.textPrimary, lineHeight: 1.55 }}>
                  {top.xPost}
                </pre>
                <div style={{ marginTop: 6, textAlign: 'right', fontSize: 10, color: top.xPost.length > 280 ? C.negative : C.textMuted }}>
                  {top.xPost.length}/280
                </div>
              </div>

              <div style={{ marginTop: S.md }}>
                <SectionTitle title="Evidencia" hint="fuente y fecha por dato" />
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: S.sm }}>
                  {top.evidence.map((e, idx) => (
                    <div key={`${e.label}-${idx}`} style={{ border: `1px solid ${C.border}`, borderRadius: R.md, padding: S.sm, background: C.bgCard }}>
                      <div style={{ fontSize: 10, color: C.textMuted, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{e.label}</div>
                      <div style={{ fontSize: F.sizeLg, fontWeight: 800, color: C.textPrimary, margin: '2px 0' }}>{e.value}</div>
                      {e.detail && <div style={{ fontSize: F.sizeXs, color: C.textSecondary }}>{e.detail}</div>}
                      <div style={{ fontSize: 10, color: C.textMuted, marginTop: 4 }}>{e.source}{e.asOf ? ` · ${e.asOf}` : ''}</div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {selected && (
            <div style={{ marginBottom: S.lg }}>
              <SectionTitle title="Versiones editoriales" hint={selected.title} />
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: S.sm }}>
                {selected.versions.map(v => (
                  <button
                    key={v.id}
                    onClick={() => setVersionId(v.id)}
                    style={{
                      padding: '6px 12px', borderRadius: R.full,
                      border: `1px solid ${versionId === v.id ? (C.accentBorder ?? C.border) : C.border}`,
                      background: versionId === v.id ? C.accent + '14' : 'transparent',
                      color: versionId === v.id ? C.accent : C.textSecondary,
                      fontSize: F.sizeXs, fontWeight: 700, cursor: 'pointer',
                    }}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
              <div style={{ border: `1px solid ${C.border}`, borderRadius: R.md, padding: S.md, background: C.bgCard }}>
                <p style={{ margin: 0, fontSize: F.sizeBase, color: C.textPrimary, lineHeight: 1.6 }}>{version?.text}</p>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: S.sm }}>
                  <button
                    onClick={() => copyText(version?.text ?? '', `ver-${selected.id}-${versionId}`)}
                    style={{ padding: '4px 10px', borderRadius: R.sm, border: `1px solid ${C.border}`, background: 'transparent', color: C.textSecondary, fontSize: F.sizeXs, fontWeight: 600, cursor: 'pointer' }}
                  >
                    {copied === `ver-${selected.id}-${versionId}` ? '✓ Copiado' : 'Copiar versión'}
                  </button>
                </div>
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(280px, 1.35fr) minmax(300px, 1fr)', gap: S.md, marginBottom: S.lg, alignItems: 'start' }}>
            <div>
              <SectionTitle title="Señales detectadas" hint="ordenadas por significancia" />
              <div style={{ display: 'flex', flexDirection: 'column', gap: S.sm }}>
                {data.insights.map(i => {
                  const conf = CONFIDENCE_META[i.confidence];
                  const active = i.id === selectedId;
                  return (
                    <button
                      key={i.id}
                      onClick={() => { setSelectedId(i.id); setVersionId('institutional'); }}
                      style={{
                        textAlign: 'left', cursor: 'pointer',
                        border: `1px solid ${active ? (C.accentBorder ?? C.border) : C.border}`,
                        borderRadius: R.md, padding: S.md,
                        background: active ? C.accent + '0A' : C.bgCard,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: S.sm, alignItems: 'center', marginBottom: 4 }}>
                        <span style={{ fontSize: F.sizeBase, fontWeight: 800, color: C.textPrimary }}>{i.title}</span>
                        <Pill text={DIMENSION_LABEL[i.dimension] ?? i.dimension} color={C.info} />
                      </div>
                      <div style={{ fontSize: F.sizeSm, color: C.textSecondary, lineHeight: 1.5 }}>{i.observation}</div>
                      <div style={{ display: 'flex', gap: 6, marginTop: 6, flexWrap: 'wrap' }}>
                        <Pill text={conf.label} color={conf.color} />
                        <Pill text={`Sig. ${i.significance}`} color={C.textMuted} />
                      </div>
                    </button>
                  );
                })}
              </div>

              {selected && selected.limitations.length > 0 && (
                <div style={{ marginTop: S.md }}>
                  <SectionTitle title="Limitaciones de esta lectura" />
                  <ul style={{ margin: 0, paddingLeft: 18, color: C.textSecondary, fontSize: F.sizeXs, lineHeight: 1.7 }}>
                    {selected.limitations.map((l, idx) => <li key={idx}>{l}</li>)}
                  </ul>
                </div>
              )}
            </div>

            <div>
              <SectionTitle title="Observaciones" hint={`${data.observations.length} métricas`} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 420, overflowY: 'auto', paddingRight: 2 }}>
                {data.observations.map((o) => {
                  const color = o.quality === 'unavailable' ? C.textMuted : o.quality === 'partial' ? C.warning : C.textPrimary;
                  return (
                    <div key={o.id} style={{ padding: '8px 10px', border: `1px solid ${C.border}`, borderRadius: R.md, background: C.bgCard }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: S.sm, alignItems: 'baseline' }}>
                        <span style={{ fontSize: F.sizeXs, fontWeight: 700, color: C.textSecondary, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{o.label}</span>
                        <span style={{ fontSize: F.sizeSm, fontWeight: 800, color, fontVariantNumeric: 'tabular-nums', textAlign: 'right', flexShrink: 0 }}>{o.value}</span>
                      </div>
                      {o.detail && <div style={{ fontSize: 10, color: C.textMuted, marginTop: 2, lineHeight: 1.35 }}>{o.detail}</div>}
                      <div style={{ fontSize: 10, color: C.textMuted, marginTop: 2, opacity: 0.85 }}>{o.source}{o.asOf ? ` · ${o.asOf}` : ''}</div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {data.notes.length > 0 && (
            <div style={{ marginBottom: S.lg }}>
              <SectionTitle title="Transparencia" />
              <div style={{ border: `1px solid ${C.border}`, borderRadius: R.md, padding: S.md, background: C.bgCard, fontSize: F.sizeXs, color: C.textSecondary, lineHeight: 1.6 }}>
                {data.notes.map((n, idx) => <div key={idx}>· {n}</div>)}
                <div style={{ marginTop: 6, color: C.textMuted }}>Fuentes: {data.sources.join(' · ')}</div>
              </div>
            </div>
          )}

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: S.sm, marginBottom: S.sm }}>
              <SectionTitle title="Historial de posts" hint="guardado en este navegador" />
              {history.length > 0 && (
                <button
                  onClick={clearHistory}
                  style={{ padding: '4px 10px', borderRadius: R.sm, border: `1px solid ${C.border}`, background: 'transparent', color: C.textMuted, fontSize: F.sizeXs, cursor: 'pointer' }}
                >
                  Vaciar
                </button>
              )}
            </div>
            {history.length === 0 ? (
              <div style={{ fontSize: F.sizeXs, color: C.textMuted }}>Aún no has guardado ningún post. Usa "Guardar" en el insight principal.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: S.sm }}>
                {history.map(h => (
                  <div key={h.id} style={{ border: `1px solid ${C.border}`, borderRadius: R.md, padding: S.md, background: C.bgCard }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: S.sm, marginBottom: 4, alignItems: 'center' }}>
                      <span style={{ fontSize: F.sizeXs, fontWeight: 700, color: C.textSecondary }}>{h.theme}</span>
                      <span style={{ fontSize: 10, color: C.textMuted }}>{fmtDate(h.at)}</span>
                    </div>
                    <pre style={{ margin: 0, whiteSpace: 'pre-wrap', fontFamily: F.family, fontSize: F.sizeXs, color: C.textPrimary, lineHeight: 1.5 }}>{h.xPost}</pre>
                    <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                      <button
                        onClick={() => copyText(h.xPost, `hist-${h.id}`)}
                        style={{ padding: '3px 9px', borderRadius: R.sm, border: `1px solid ${C.border}`, background: 'transparent', color: C.textSecondary, fontSize: 10, fontWeight: 600, cursor: 'pointer' }}
                      >
                        {copied === `hist-${h.id}` ? '✓ Copiado' : 'Copiar'}
                      </button>
                      <a
                        href={`https://x.com/intent/tweet?text=${encodeURIComponent(h.xPost)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{ padding: '3px 9px', borderRadius: R.sm, border: `1px solid ${C.accentBorder ?? C.border}`, background: C.accent + '14', color: C.accent, fontSize: 10, fontWeight: 700, textDecoration: 'none' }}
                      >
                        Publicar en X
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <p style={{ marginTop: S.lg, fontSize: 10, color: C.textMuted, lineHeight: 1.5 }}>
            Este panel analiza datos de mercado con fines informativos. No es asesoramiento financiero. Las divergencias
            son observaciones sobre precios y posicionamiento implícito, no predicciones ni datos de flujos reales.
          </p>
        </>
      )}
    </div>
  );
}
