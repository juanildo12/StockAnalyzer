'use client';

import { useState } from 'react';
import { colors as C, radius as R, font as F, spacing as S } from '@/src/utils/webTheme';

/**
 * Ayuda contextual colapsable para las secciones del SPY 0/3 Timing System.
 * Mismo patrón visual que el help de Precio vs EPS.
 */
export default function SectionHelp({
  title,
  sub,
  children,
}: {
  title: string;
  sub?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div style={{ marginBottom: S.sm }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: S.sm, flexWrap: 'wrap' }}>
        <div>
          <div
            style={{
              fontSize: F.sizeSm,
              fontWeight: 700,
              color: C.textPrimary,
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
            }}
          >
            {title}
          </div>
          {sub && <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginTop: 2 }}>{sub}</div>}
        </div>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          style={{
            width: 18,
            height: 18,
            borderRadius: R.full,
            border: `1px solid ${open ? C.infoBorder : C.border}`,
            background: open ? C.infoBg : C.bgElevated,
            color: C.info,
            cursor: 'pointer',
            fontSize: 10,
            fontWeight: 700,
            fontFamily: F.mono,
            lineHeight: '16px',
            padding: 0,
            flexShrink: 0,
          }}
          aria-label={`Ayuda: ${title}`}
          aria-expanded={open}
        >
          ?
        </button>
      </div>
      {open && (
        <div
          style={{
            marginTop: S.sm,
            background: C.bgElevated,
            border: `1px solid ${C.infoBorder}`,
            borderRadius: R.lg,
            padding: S.md,
            fontSize: F.sizeXs,
            color: C.textMuted,
            lineHeight: 1.7,
          }}
        >
          {children}
        </div>
      )}
    </div>
  );
}
