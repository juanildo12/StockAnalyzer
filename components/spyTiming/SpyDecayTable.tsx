'use client';

import { useState } from 'react';
import { colors as C, radius as R, font as F, spacing as S } from '@/src/utils/webTheme';

/**
 * Tabla ilustrativa de decay/coste del tiempo (0DTE vs 3DTE).
 * Datos de ejemplo del sistema: editar aquí para ajustar cifras ilustrativas.
 */
type Row = {
  hour: string;
  premium0: string;
  gain0: string;
  decay0: string;
  hoursPerDollar0: string;
  premium3: string;
  gain3: string;
  decay3: string;
  hoursPerDollar3: string;
};

const ROWS: Row[] = [
  {
    hour: '10:00 ET',
    premium0: '~$2.80',
    gain0: '~$40–$60',
    decay0: 'Bajo–moderado',
    hoursPerDollar0: 'Variable',
    premium3: '~$4.20',
    gain3: '~$35–$55',
    decay3: 'Bajo',
    hoursPerDollar3: 'Más holgado',
  },
  {
    hour: '12:00 ET',
    premium0: '~$2.10',
    gain0: '~$30–$50',
    decay0: 'Acelerado',
    hoursPerDollar0: 'Menor ventana',
    premium3: '~$3.90',
    gain3: '~$35–$50',
    decay3: 'Bajo',
    hoursPerDollar3: 'Estable',
  },
  {
    hour: '14:00 ET',
    premium0: '~$1.40',
    gain0: '~$20–$40',
    decay0: 'Alto',
    hoursPerDollar0: 'Muy corto',
    premium3: '~$3.60',
    gain3: '~$30–$45',
    decay3: 'Moderado',
    hoursPerDollar3: 'Más tiempo',
  },
  {
    hour: '15:30 ET',
    premium0: '~$0.60',
    gain0: '~$10–$25',
    decay0: 'Extremo',
    hoursPerDollar0: 'Crítico',
    premium3: '~$3.30',
    gain3: '~$25–$40',
    decay3: 'Moderado–alto',
    hoursPerDollar3: 'Reduce hacia cierre',
  },
];

export default function SpyDecayTable() {
  const [mode, setMode] = useState<'compare' | '0dte'>('compare');

  const cellHead: React.CSSProperties = {
    textAlign: 'left',
    padding: '10px 12px',
    fontSize: F.sizeXs,
    color: C.textMuted,
    textTransform: 'uppercase',
    letterSpacing: '0.05em',
    borderBottom: `1px solid ${C.border}`,
    whiteSpace: 'nowrap',
  };

  const cell: React.CSSProperties = {
    padding: '12px',
    fontSize: F.sizeSm,
    color: C.textSecondary,
    borderBottom: `1px solid ${C.divider}`,
    verticalAlign: 'top',
  };

  return (
    <div
      style={{
        borderRadius: R.xl,
        border: `1px solid ${C.border}`,
        background: C.bgCard,
        padding: S.xl,
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-start',
          justifyContent: 'space-between',
          gap: S.md,
          marginBottom: S.lg,
        }}
      >
        <div>
          <h3 style={{ margin: 0, color: C.textPrimary, fontSize: F.sizeLg, fontWeight: 700 }}>
            Tabla de Decay / Coste del Tiempo
          </h3>
          <p style={{ margin: `${S.xs} 0 0`, color: C.textMuted, fontSize: F.sizeSm, maxWidth: 560 }}>
            Comparativa ilustrativa 0DTE vs 3DTE. Los valores son orientativos para el framework del sistema,
            no datos de mercado en tiempo real.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
          {(['compare', '0dte'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              style={{
                padding: '6px 12px',
                borderRadius: R.full,
                border: `1px solid ${mode === m ? C.accentBorder : C.border}`,
                background: mode === m ? C.accentGlow : 'transparent',
                color: mode === m ? C.accentLight : C.textMuted,
                cursor: 'pointer',
                fontSize: F.sizeXs,
                fontFamily: F.family,
              }}
            >
              {m === 'compare' ? 'Comparar lado a lado' : 'Solo 0DTE'}
            </button>
          ))}
        </div>
      </div>

      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', minWidth: mode === 'compare' ? 900 : 500, borderCollapse: 'collapse' }}>
          <thead>
            <tr>
              <th style={cellHead}>Hora</th>
              {mode === 'compare' ? (
                <>
                  <th style={{ ...cellHead, color: C.positive }}>0DTE · Premium aprox.</th>
                  <th style={cellHead}>0DTE · Gain / $1 SPY</th>
                  <th style={cellHead}>0DTE · Decay/h</th>
                  <th style={cellHead}>0DTE · Horas por $1 mov.</th>
                  <th style={{ ...cellHead, color: C.info }}>3DTE · Premium aprox.</th>
                  <th style={cellHead}>3DTE · Gain / $1 SPY</th>
                  <th style={cellHead}>3DTE · Decay/h</th>
                  <th style={cellHead}>3DTE · Horas por $1 mov.</th>
                </>
              ) : (
                <>
                  <th style={{ ...cellHead, color: C.positive }}>Premium aprox.</th>
                  <th style={cellHead}>Gain por $1 de movimiento SPY</th>
                  <th style={cellHead}>Decay por hora</th>
                  <th style={cellHead}>Horas que compra $1 de movimiento</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {ROWS.map((r) => (
              <tr key={r.hour}>
                <td style={{ ...cell, fontFamily: F.mono, color: C.textPrimary, fontWeight: 600 }}>{r.hour}</td>
                {mode === 'compare' ? (
                  <>
                    <td style={cell}>{r.premium0}</td>
                    <td style={cell}>{r.gain0}</td>
                    <td style={cell}>{r.decay0}</td>
                    <td style={cell}>{r.hoursPerDollar0}</td>
                    <td style={cell}>{r.premium3}</td>
                    <td style={cell}>{r.gain3}</td>
                    <td style={cell}>{r.decay3}</td>
                    <td style={cell}>{r.hoursPerDollar3}</td>
                  </>
                ) : (
                  <>
                    <td style={cell}>{r.premium0}</td>
                    <td style={cell}>{r.gain0}</td>
                    <td style={cell}>{r.decay0}</td>
                    <td style={cell}>{r.hoursPerDollar0}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div
        style={{
          marginTop: S.md,
          fontSize: F.sizeXs,
          color: C.textMuted,
          lineHeight: 1.5,
        }}
      >
        Nota: “Gain por $1 de movimiento de SPY” y los decays son estimaciones ilustrativas del framework; el
        resultado real depende del strike, IV, gamma y condiciones del mercado.
      </div>
    </div>
  );
}
