'use client';

import { useEffect, useState } from 'react';
import { colors as C, radius as R, font as F, spacing as S } from '@/src/utils/webTheme';
import {
  computeSpyTimingState,
  formatCountdown,
  secondsToNextChange,
  type SpyTimingState,
} from '@/src/lib/spyTiming/time';

/**
 * Reloj de ventanas SPY 0DTE / Blackout / 3DTE con countdown en vivo.
 */
export default function SpyTimingClock() {
  const [state, setState] = useState<SpyTimingState | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    const tick = () => {
      setState(computeSpyTimingState());
      setSecondsLeft(secondsToNextChange());
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  if (!state) {
    return (
      <div
        style={{
          padding: S.lg,
          borderRadius: R.lg,
          border: `1px solid ${C.border}`,
          background: C.bgElevated,
          color: C.textMuted,
          fontFamily: F.mono,
        }}
      >
        Cargando reloj…
      </div>
    );
  }

  const windowStyles: Record<
    string,
    { bg: string; border: string; text: string; accent: string }
  > = {
    '0DTE': {
      bg: C.positiveBg,
      border: C.positiveBorder,
      text: C.positive,
      accent: C.positive,
    },
    BLACKOUT: {
      bg: C.negativeBg,
      border: C.negativeBorder,
      text: C.negative,
      accent: C.negative,
    },
    '3DTE': {
      bg: C.infoBg,
      border: C.infoBorder,
      text: C.info,
      accent: C.info,
    },
    CLOSED: {
      bg: C.bgElevated,
      border: C.border,
      text: C.textMuted,
      accent: C.textSecondary,
    },
  };

  const ws = windowStyles[state.window] || windowStyles.CLOSED;

  return (
    <div
      style={{
        borderRadius: R.xl,
        border: `1px solid ${ws.border}`,
        background: C.bgCard,
        padding: S.xl,
        display: 'flex',
        flexDirection: 'column',
        gap: S.md,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: S.sm,
        }}
      >
        <span
          style={{
            fontSize: F.sizeXs,
            letterSpacing: '0.08em',
            textTransform: 'uppercase',
            color: C.textMuted,
            fontFamily: F.mono,
          }}
        >
          Reloj de ventanas (ET)
        </span>
        <span
          style={{
            fontSize: F.sizeSm,
            color: C.textSecondary,
            fontFamily: F.mono,
          }}
        >
          {state.timeLabel}
        </span>
      </div>

      <div
        style={{
          display: 'inline-flex',
          alignSelf: 'flex-start',
          padding: '6px 12px',
          borderRadius: R.full,
          border: `1px solid ${ws.border}`,
          background: ws.bg,
          color: ws.text,
          fontWeight: 700,
          fontSize: F.sizeSm,
          letterSpacing: '0.04em',
        }}
      >
        {state.windowLabel}
      </div>

      <div
        style={{
          fontSize: F.sizeSm,
          color: C.textSecondary,
          lineHeight: 1.5,
          maxWidth: 640,
        }}
      >
        {state.windowDescription}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: S.md,
          marginTop: S.sm,
        }}
      >
        <div
          style={{
            padding: S.md,
            borderRadius: R.lg,
            background: C.bgElevated,
            border: `1px solid ${C.border}`,
          }}
        >
          <div
            style={{
              fontSize: F.sizeXs,
              color: C.textMuted,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              marginBottom: 6,
            }}
          >
            Próximo cambio
          </div>
          <div
            style={{
              fontSize: F.sizeBase,
              color: C.textPrimary,
              fontWeight: 600,
            }}
          >
            {state.nextLabel}
          </div>
        </div>
        <div
          style={{
            padding: S.md,
            borderRadius: R.lg,
            background: C.bgElevated,
            border: `1px solid ${C.border}`,
          }}
        >
          <div
            style={{
              fontSize: F.sizeXs,
              color: C.textMuted,
              textTransform: 'uppercase',
              letterSpacing: '0.06em',
              marginBottom: 6,
            }}
          >
            Cuenta regresiva
          </div>
          <div
            style={{
              fontSize: F.sizeXl,
              color: ws.accent,
              fontFamily: F.mono,
              fontWeight: 700,
            }}
          >
            {formatCountdown(secondsLeft)}
          </div>
        </div>
      </div>

      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: S.sm,
          marginTop: S.xs,
          fontSize: F.sizeXs,
          color: C.textMuted,
        }}
      >
        <span style={{ color: C.positive }}>● 9:30–11:30 ET: 0DTE Eligible</span>
        <span style={{ color: C.negative }}>● 11:30–13:00 ET: Blackout</span>
        <span style={{ color: C.info }}>● 13:00–16:00 ET: 3DTE Eligible</span>
      </div>
    </div>
  );
}
