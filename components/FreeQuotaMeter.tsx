'use client';

import { useEffect, useState } from 'react';
import { colors as C, radius as R, font as F, spacing as S } from '@/src/utils/webTheme';
import { FREE_QUOTA_LABELS, type FreeQuotaBucketKey } from '@/src/lib/freeLimits';
import {
  fetchFreeQuota,
  FREE_QUOTA_UPDATED_EVENT,
  type FreeQuotaSnapshot,
} from '@/src/lib/freeQuotaClient';

const BUCKET_ORDER: FreeQuotaBucketKey[] = ['analysis', 'tradePicks', 'screener', 'briefing', 'advanced'];

interface FreeQuotaMeterProps {
  plan?: string;
}

export default function FreeQuotaMeter({ plan = 'free' }: FreeQuotaMeterProps) {
  const [snapshot, setSnapshot] = useState<FreeQuotaSnapshot | null>(null);

  useEffect(() => {
    if (plan !== 'free') return;
    let cancelled = false;

    const load = async () => {
      const next = await fetchFreeQuota();
      if (!cancelled) setSnapshot(next);
    };

    load();
    const interval = window.setInterval(load, 60_000);
    const onFocus = () => load();
    const onUpdate = () => load();
    window.addEventListener('focus', onFocus);
    window.addEventListener(FREE_QUOTA_UPDATED_EVENT, onUpdate);

    return () => {
      cancelled = true;
      window.clearInterval(interval);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener(FREE_QUOTA_UPDATED_EVENT, onUpdate);
    };
  }, [plan]);

  if (plan !== 'free' || !snapshot) return null;

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => { window.location.href = '/settings/billing'; }}
      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') window.location.href = '/settings/billing'; }}
      style={{
        margin: `0 ${S.sm} ${S.sm}`,
        padding: S.md,
        borderRadius: R.lg,
        border: `1px solid ${C.border}`,
        background: C.bgCard,
        cursor: 'pointer',
        transition: 'border-color 0.15s ease, background 0.15s ease',
      }}
      onMouseEnter={(e) => { e.currentTarget.style.borderColor = C.borderHover; e.currentTarget.style.background = C.bgCardHover; }}
      onMouseLeave={(e) => { e.currentTarget.style.borderColor = C.border; e.currentTarget.style.background = C.bgCard; }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: S.xs }}>
        <span style={{ fontSize: F.sizeXs, fontWeight: 700, color: C.textSecondary, letterSpacing: '0.03em' }}>
          FREE HOY
        </span>
        <span style={{ fontSize: F.sizeXs, color: C.accentLight, fontWeight: 600 }}>Ampliar</span>
      </div>

      {BUCKET_ORDER.map((key) => {
        const bucket = snapshot.buckets[key];
        if (!bucket) return null;
        const pct = bucket.limit > 0 ? Math.min(100, (bucket.used / bucket.limit) * 100) : 0;
        const barColor = bucket.remaining === 0 ? C.negative : bucket.remaining <= 1 ? C.warning : C.accent;
        return (
          <div key={key} style={{ marginTop: S.xs }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: F.sizeXs, color: C.textMuted }}>{FREE_QUOTA_LABELS[key]}</span>
              <span style={{ fontSize: F.sizeXs, color: barColor, fontWeight: 600, fontFamily: F.mono }}>
                {bucket.used}/{bucket.limit}
              </span>
            </div>
            <div style={{ height: 3, borderRadius: R.full, background: C.divider, marginTop: 3, overflow: 'hidden' }}>
              <div style={{ width: `${pct}%`, height: '100%', borderRadius: R.full, background: barColor }} />
            </div>
          </div>
        );
      })}

      {!snapshot.available && (
        <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginTop: S.xs }}>
          Límite de 5 usos diarios por herramienta.
        </div>
      )}
    </div>
  );
}
