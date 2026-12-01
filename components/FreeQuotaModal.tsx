'use client';

import { useEffect, useState } from 'react';
import { colors as C, radius as R, font as F, spacing as S } from '@/src/utils/webTheme';
import {
  FREE_QUOTA_EXCEEDED_EVENT,
  requestFreeQuotaRefresh,
  type FreeQuotaExceededDetail,
} from '@/src/lib/freeQuotaClient';

export default function FreeQuotaModal() {
  const [detail, setDetail] = useState<FreeQuotaExceededDetail | null>(null);

  useEffect(() => {
    const onExceeded = (event: Event) => {
      const custom = event as CustomEvent<FreeQuotaExceededDetail>;
      setDetail(custom.detail || {});
    };
    window.addEventListener(FREE_QUOTA_EXCEEDED_EVENT, onExceeded);
    return () => window.removeEventListener(FREE_QUOTA_EXCEEDED_EVENT, onExceeded);
  }, []);

  useEffect(() => {
    const originalFetch = window.fetch;
    if ((originalFetch as any).__prospectorFreeQuota) return;

    const patched: typeof window.fetch = async (...args) => {
      const res = await originalFetch(...args);
      if (res.headers.get('X-Free-Quota-Limit')) requestFreeQuotaRefresh();

      if (res.status === 429) {
        let body: any = null;
        try {
          body = await res.clone().json();
        } catch {
          body = null;
        }
        if (body?.code === 'FREE_DAILY_LIMIT') {
          window.dispatchEvent(new CustomEvent(FREE_QUOTA_EXCEEDED_EVENT, {
            detail: {
              message: body.message || body.error,
              limit: typeof body.limit === 'number' ? body.limit : undefined,
              label: body.label,
              upgradeUrl: body.upgradeUrl || '/settings/billing',
            } satisfies FreeQuotaExceededDetail,
          }));
        }
      }

      return res;
    };

    (patched as any).__prospectorFreeQuota = true;
    window.fetch = patched;
    return () => {
      if (window.fetch === patched) window.fetch = originalFetch;
    };
  }, []);

  if (!detail) return null;

  const limit = detail.limit;
  const message = detail.message
    || (limit
      ? `Has usado tus ${limit} consultas gratuitas de hoy${detail.label ? ` de ${detail.label}` : ''}.`
      : 'Has alcanzado el límite diario de tu plan Free.');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Límite del plan Free alcanzado"
      onClick={() => setDetail(null)}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 2147483000,
        background: 'rgba(0,0,0,0.62)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: S.lg,
      }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{
          width: '100%',
          maxWidth: 420,
          borderRadius: R.xl,
          border: `1px solid ${C.accentBorder}`,
          background: C.bgCard,
          boxShadow: `0 24px 64px ${C.accent15}`,
          padding: S.xl,
        }}
      >
        <div style={{
          width: 44, height: 44, borderRadius: R.lg,
          background: `linear-gradient(135deg, ${C.accent}, ${C.info})`,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 22, marginBottom: S.md,
        }}>⚡</div>

        <h2 style={{ margin: 0, fontSize: F.sizeXl, color: C.textPrimary, fontWeight: 700 }}>
          Límite diario alcanzado
        </h2>
        <p style={{ margin: `${S.sm} 0 ${S.lg}`, fontSize: F.sizeSm, color: C.textSecondary, lineHeight: 1.55 }}>
          {message}
        </p>

        <div style={{
          borderRadius: R.md,
          border: `1px solid ${C.border}`,
          background: C.bgElevated,
          padding: S.md,
          marginBottom: S.lg,
        }}>
          <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginBottom: 3 }}>Con Pro desbloqueas</div>
          <div style={{ fontSize: F.sizeSm, color: C.textPrimary, lineHeight: 1.55 }}>
            Análisis y picks ilimitados, backtesting, opciones, AI Coach y alertas.
          </div>
        </div>

        <div style={{ display: 'flex', gap: S.sm }}>
          <a
            href={detail.upgradeUrl || '/settings/billing'}
            style={{
              flex: 1,
              textDecoration: 'none',
              textAlign: 'center',
              padding: `${S.sm} ${S.md}`,
              borderRadius: R.md,
              background: C.accent,
              color: C.textPrimary,
              fontSize: F.sizeSm,
              fontWeight: 700,
            }}
          >
            Ver planes Pro
          </a>
          <button
            onClick={() => setDetail(null)}
            style={{
              padding: `${S.sm} ${S.md}`,
              borderRadius: R.md,
              border: `1px solid ${C.border}`,
              background: 'transparent',
              color: C.textSecondary,
              cursor: 'pointer',
              fontSize: F.sizeSm,
              fontWeight: 600,
              fontFamily: F.family,
            }}
          >
            Seguir explorando
          </button>
        </div>

        <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginTop: S.md, textAlign: 'center' }}>
          El contador se reinicia cada día.
        </div>
      </div>
    </div>
  );
}
