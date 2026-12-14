'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSession } from 'next-auth/react';
import { colors as C, font as F, radius as R } from '@/src/utils/webTheme';
import { isAdminEmail } from '@/src/lib/admin';
import { buildDailyInsightXPost, dailyXPostStatus, type DailyXPostStatus } from '@/src/lib/market/dailyXPost';
import { buildNarrative } from '@/src/lib/market/dailySummary';
import type { DailySummaryResponse } from '@/src/lib/market/dailySummaryClient';

interface AdminDailyInsightsCardProps {
  data: DailySummaryResponse | null;
  onRefresh?: () => void | Promise<void>;
}

export default function AdminDailyInsightsCard({ data, onRefresh }: AdminDailyInsightsCardProps) {
  const { data: session } = useSession();
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const [now, setNow] = useState<Date | null>(null);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => {
      setNow(new Date());
      setTick(value => value + 1);
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const copy = useCallback(async (text: string) => {
    try {
      await navigator.clipboard.writeText(buildDailyInsightXPost(text));
      setCopied(true);
      setError('');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError('No se pudo copiar. Selecciona el texto manualmente.');
    }
  }, []);

  const narrative = useMemo(() => {
    if (!data) return '';
    const seed = (now ? now.getTime() : Date.now()) + tick * 7919;
    const generated = buildNarrative(
      data.indices,
      data.pulse,
      data.newsSentiment,
      data.outlook.score,
      data.outlook.bias,
      seed,
    );
    return (generated || data.outlook.narrative || data.outlook.insights?.[0]?.text || '').trim();
  }, [data, now, tick]);

  if (!isAdminEmail(session?.user?.email)) return null;
  if (!narrative) return null;
  const state: DailyXPostStatus = now ? dailyXPostStatus(now) : 'pre';
  const status = state === 'open'
    ? { label: 'Listo para publicar', color: C.positive, bg: C.positiveBg, border: C.positiveBorder }
    : state === 'pre'
      ? { label: 'Esperando 14:00 ET', color: C.warning, bg: C.warningBg, border: C.warningBorder }
      : state === 'post'
        ? { label: 'Ventana cerrada', color: C.textMuted, bg: C.bgElevated, border: C.border }
        : { label: 'Fin de semana', color: C.textMuted, bg: C.bgElevated, border: C.border };
  const updated = data?.updatedAt
    ? new Intl.DateTimeFormat('en-US', {
        timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit',
      }).format(new Date(data.updatedAt))
    : null;

  return (
    <div style={{
      marginBottom: 14, padding: '10px 12px', borderRadius: R.md,
      border: `1px solid ${C.accentBorder}`, background: C.bgCard,
    }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        gap: 8, flexWrap: 'wrap', marginBottom: 6,
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <div style={{
            fontSize: 10, fontWeight: 800, letterSpacing: '0.5px',
            textTransform: 'uppercase', color: C.textSecondary,
          }}>
            Insight para X
          </div>
          <span style={{
            fontSize: 9.5, fontWeight: 800, padding: '1px 6px', borderRadius: R.full,
            background: C.accent12, color: C.accent, border: `1px solid ${C.accentBorder}`,
          }}>
            solo admin
          </span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span style={{
            fontSize: 9.5, fontWeight: 800, padding: '1px 7px', borderRadius: R.full,
            background: status.bg, color: status.color, border: `1px solid ${status.border}`,
          }}>
            {status.label}
          </span>
          <span style={{ fontSize: 9.5, color: C.textMuted }}>
            {updated ? `act. ${updated} ET` : 'basado en el cierre real'}
          </span>
        </div>
      </div>
      <p style={{
        margin: 0, fontSize: 12, color: C.textSecondary, lineHeight: 1.55,
      }}>
        {narrative}
      </p>
      <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => void copy(narrative)}
          style={{
            padding: '4px 9px', borderRadius: R.sm, border: `1px solid ${C.border}`,
            background: C.bgElevated, color: copied ? C.positive : C.textSecondary,
            fontWeight: 700, fontSize: 10.5, cursor: 'pointer', fontFamily: F.family,
          }}
        >
          {copied ? '✓ Copiado' : 'Copiar'}
        </button>
        <a
          href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(buildDailyInsightXPost(narrative))}`}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            padding: '4px 9px', borderRadius: R.sm, border: 'none',
            background: C.accent, color: '#fff', fontWeight: 800, fontSize: 10.5,
            textDecoration: 'none', fontFamily: F.family,
          }}
        >
          X ↗
        </a>
        <span style={{ fontSize: 9.5, color: C.textMuted }}>{narrative.length} car.</span>
        {onRefresh && (
          <button
            type="button"
            onClick={() => void onRefresh()}
            style={{
              padding: '4px 9px', borderRadius: R.sm, border: `1px solid ${C.border}`,
              background: 'transparent', color: C.textMuted,
              fontWeight: 600, fontSize: 10.5, cursor: 'pointer', fontFamily: F.family,
            }}
          >
            ↻ Actualizar
          </button>
        )}
      </div>
      {error && <div style={{ fontSize: 10.5, color: C.negative, marginTop: 4 }}>{error}</div>}
      <div style={{ fontSize: 9.5, color: C.textMuted, marginTop: 6, lineHeight: 1.4 }}>
        Texto rotativo cada 30 s · Datos cada 5 min · Copiar incluye enlace UTM y cashtags (≤280). Son lecturas del cierre, no recomendaciones.
      </div>
    </div>
  );
}
