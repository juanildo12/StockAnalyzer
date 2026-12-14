'use client';

import { useEffect, useMemo, useState } from 'react';
import { colors as C, radius as R, font as F, spacing as S } from '@/src/utils/webTheme';
import { computeSpySizing, type SizingResult } from '@/src/lib/spyTiming/sizing';

/**
 * Calculadora de position sizing para opciones SPY (educativa).
 */
interface Props {
  onResultChange?: (result: SizingResult) => void;
}

export default function SpySizingCalculator({ onResultChange }: Props) {
  const [accountSize, setAccountSize] = useState('10000');
  const [riskPct, setRiskPct] = useState('1');
  const [premium, setPremium] = useState('2.5');
  const [stopPct, setStopPct] = useState('20');

  const result = useMemo(() => {
    const acc = parseFloat(accountSize.replace(/,/g, ''));
    const rp = parseFloat(riskPct);
    const pr = parseFloat(premium);
    const sp = parseFloat(stopPct);
    return computeSpySizing({
      accountSize: acc,
      riskPct: rp,
      premium: pr,
      stopPct: sp,
    });
  }, [accountSize, riskPct, premium, stopPct]);

  useEffect(() => {
    onResultChange?.(result);
  }, [result, onResultChange]);

  const fmtDollars = (n: number) =>
    n.toLocaleString('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '10px 12px',
    borderRadius: R.md,
    border: `1px solid ${C.border}`,
    background: C.bgInput,
    color: C.textPrimary,
    fontFamily: F.mono,
    fontSize: F.sizeSm,
    outline: 'none',
  };

  const labelStyle: React.CSSProperties = {
    display: 'block',
    fontSize: F.sizeXs,
    color: C.textMuted,
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
    marginBottom: 6,
  };

  return (
    <div
      style={{
        borderRadius: R.xl,
        border: `1px solid ${C.border}`,
        background: C.bgCard,
        padding: S.xl,
      }}
    >
      <div style={{ marginBottom: S.lg }}>
        <h3 style={{ margin: 0, color: C.textPrimary, fontSize: F.sizeLg, fontWeight: 700 }}>
          Calculadora de Position Sizing
        </h3>
        <p style={{ margin: `${S.xs} 0 0`, color: C.textMuted, fontSize: F.sizeSm, lineHeight: 1.5 }}>
          Fórmula: riesgo de cuenta × % de riesgo ÷ (premium × 100 × % de stop). Resultado redondeado hacia
          abajo.
        </p>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: S.md,
          marginBottom: S.lg,
        }}
      >
        <div>
          <label style={labelStyle}>Tamaño de cuenta (USD)</label>
          <input
            type="text"
            inputMode="decimal"
            value={accountSize}
            onChange={(e) => setAccountSize(e.target.value)}
            style={inputStyle}
            placeholder="10000"
          />
        </div>
        <div>
          <label style={labelStyle}>% de riesgo por operación</label>
          <input
            type="number"
            step="0.25"
            min="0.1"
            value={riskPct}
            onChange={(e) => setRiskPct(e.target.value)}
            style={inputStyle}
            placeholder="1"
          />
        </div>
        <div>
          <label style={labelStyle}>Premium del contrato (USD por acción)</label>
          <input
            type="number"
            step="0.05"
            min="0.01"
            value={premium}
            onChange={(e) => setPremium(e.target.value)}
            style={inputStyle}
            placeholder="2.50"
          />
        </div>
        <div>
          <label style={labelStyle}>% de stop (pérdida máxima del contrato)</label>
          <input
            type="number"
            step="5"
            min="5"
            value={stopPct}
            onChange={(e) => setStopPct(e.target.value)}
            style={inputStyle}
            placeholder="20"
          />
        </div>
      </div>

      <div
        style={{
          borderTop: `1px solid ${C.divider}`,
          paddingTop: S.lg,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: S.md,
        }}
      >
        <div
          style={{
            padding: S.md,
            borderRadius: R.lg,
            background: result.insufficient ? C.warningBg : C.positiveBg,
            border: `1px solid ${result.insufficient ? C.warningBorder : C.positiveBorder}`,
          }}
        >
          <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginBottom: 4 }}>Contratos sugeridos</div>
          <div
            style={{
              fontSize: F.sizeXxl,
              fontFamily: F.mono,
              fontWeight: 700,
              color: result.insufficient ? C.warning : C.positive,
            }}
          >
            {result.insufficient ? '0' : result.contracts}
          </div>
          <div style={{ fontSize: F.sizeXs, color: C.textSecondary, marginTop: 6 }}>{result.note}</div>
        </div>
        <div
          style={{
            padding: S.md,
            borderRadius: R.lg,
            background: C.bgElevated,
            border: `1px solid ${C.border}`,
          }}
        >
          <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginBottom: 4 }}>Dólares en riesgo (cuenta)</div>
          <div style={{ fontSize: F.sizeLg, fontFamily: F.mono, color: C.textPrimary, fontWeight: 600 }}>
            {fmtDollars(result.riskDollars)}
          </div>
          <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginTop: 6 }}>
            {riskPct}% de {fmtDollars(parseFloat(accountSize.replace(/,/g, '')) || 0)}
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
          <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginBottom: 4 }}>Riesgo por contrato</div>
          <div style={{ fontSize: F.sizeLg, fontFamily: F.mono, color: C.textPrimary, fontWeight: 600 }}>
            {fmtDollars(result.riskPerContract)}
          </div>
          <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginTop: 6 }}>
            Premium {fmtDollars(parseFloat(premium) || 0)} × 100 × {stopPct}%
          </div>
        </div>
      </div>
    </div>
  );
}
