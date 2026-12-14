'use client';

import { useMemo, useState } from 'react';
import { colors as C, radius as R, font as F, spacing as S } from '@/src/utils/webTheme';
import type { SpyTimingWindow } from '@/src/lib/spyTiming/time';
import { computeSpySizing } from '@/src/lib/spyTiming/sizing';

export type EventDay = 'none' | 'cpi' | 'fomc' | 'nfp' | 'opex';

export interface ChecklistState {
  q1: boolean | null; // hora/ventana revisada (automático OK si coincide contexto)
  q2: boolean | null; // nivel significativo
  q3: boolean | null; // reacción clara
  q4: 'alcista' | 'bajista' | null;
  q5: boolean | null; // invalidación definida
  q6: '0dte' | '3dte' | null; // contrato coincide con ventana
  q7: EventDay;
  // q8 usa sizing externo
}

interface Props {
  currentWindow: SpyTimingWindow;
  /** Resultado de sizing externo (puede venir de la calculadora compartida) */
  sizingContracts: number;
  sizingInsufficient: boolean;
}

const Q_CARD: React.CSSProperties = {
  padding: S.md,
  borderRadius: R.lg,
  border: `1px solid ${C.border}`,
  background: C.bgElevated,
};

export default function SpyDecisionChecklist({ currentWindow, sizingContracts, sizingInsufficient }: Props) {
  const [st, setSt] = useState<ChecklistState>({
    q1: null,
    q2: null,
    q3: null,
    q4: null,
    q5: null,
    q6: null,
    q7: 'none',
  });

  const autoQ1Ok =
    currentWindow === '0DTE' || currentWindow === '3DTE'
      ? true
      : currentWindow === 'BLACKOUT'
        ? false
        : false;

  const reasons: string[] = [];

  const evaluation = useMemo(() => {
    const r: string[] = [];

    // Q1
    const q1Ok = autoQ1Ok && st.q1 !== false;
    if (currentWindow === 'CLOSED') r.push('Mercado cerrado: no hay ventana elegible.');
    if (currentWindow === 'BLACKOUT') r.push('Ventana BLACKOUT (11:30–13:00 ET): no operar según el sistema.');
    if (st.q1 === false) r.push('No confirmaste revisar la hora/ventana antes de operar.');

    // Q2-Q5
    if (st.q2 !== true) r.push('Falta confirmar un nivel significativo claro.');
    if (st.q3 !== true) r.push('Falta confirmar una reacción clara (no solo un toque).');
    if (!st.q4) r.push('Define si la tesis es alcista o bajista.');
    if (st.q5 !== true) r.push('Define la invalidación antes de entrar.');

    // Q6: debe coincidir con ventana actual
    if (!st.q6) {
      r.push('Elige si el contrato es 0DTE o 3DTE y que coincida con la ventana.');
    } else if (currentWindow === '0DTE' && st.q6 !== '0dte') {
      r.push('En ventana 0DTE Eligible debes operar con contexto 0DTE (según tu plan).');
    } else if (currentWindow === '3DTE' && st.q6 !== '3dte') {
      r.push('En ventana 3DTE Eligible el checklist exige seleccionar 3DTE como elección del contrato.');
    } else if (currentWindow === 'CLOSED') {
      r.push('Sin ventana elegible abierta.');
    }

    // Q7
    if (st.q7 !== 'none') {
      r.push(
        `Día de evento importante marcado (${st.q7.toUpperCase()}): exige mayor cautela o evitar operar según tu regla.`
      );
    }

    // Q8
    if (sizingInsufficient || sizingContracts < 1) {
      r.push('La fórmula de sizing devuelve < 1 contrato: no cumples el criterio mínimo.');
    }

    return r;
  }, [st, currentWindow, autoQ1Ok, sizingContracts, sizingInsufficient]);

  const allowed = evaluation.length === 0 && currentWindow !== 'CLOSED' && currentWindow !== 'BLACKOUT';

  const toggleYesNo = (
    key: 'q2' | 'q3' | 'q5',
    val: boolean
  ) => setSt((s) => ({ ...s, [key]: s[key] === val ? null : val }));

  return (
    <div
      style={{
        borderRadius: R.xl,
        border: `1px solid ${C.border}`,
        background: C.bgCard,
        padding: S.xl,
      }}
    >
      <h3 style={{ margin: `0 0 ${S.sm} 0`, color: C.textPrimary, fontSize: F.sizeLg, fontWeight: 700 }}>
        Decision Tree / Checklist Interactivo
      </h3>
      <p style={{ margin: `0 0 ${S.lg} 0`, color: C.textMuted, fontSize: F.sizeSm, lineHeight: 1.5 }}>
        Completa los 8 pasos antes de operar. Si falla cualquier paso, el resultado es <strong>No Trade</strong>.
        (Paso 8 usa el resultado de la calculadora de arriba.)
      </p>

      <div style={{ display: 'flex', flexDirection: 'column', gap: S.md }}>
        {/* Q1 */}
        <div style={Q_CARD}>
          <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginBottom: 4 }}>Paso 1</div>
          <div style={{ color: C.textPrimary, fontWeight: 600, marginBottom: 8 }}>
            ¿Qué hora es? (automático según el reloj)
          </div>
          <div style={{ fontSize: F.sizeSm, color: C.textSecondary }}>
            Ventana actual:{' '}
            <span style={{ fontFamily: F.mono, color: C.textPrimary }}>{currentWindow}</span>.{' '}
            {autoQ1Ok ? (
              <span style={{ color: C.positive }}>Hora/ventana dentro de una franja elegible.</span>
            ) : (
              <span style={{ color: C.negative }}>
                No estás en 0DTE ni 3DTE elegible (mercado cerrado o blackout).
              </span>
            )}
          </div>
          <label
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: S.sm,
              marginTop: S.sm,
              cursor: 'pointer',
              fontSize: F.sizeSm,
              color: C.textSecondary,
            }}
          >
            <input
              type="checkbox"
              checked={st.q1 === true}
              onChange={(e) => setSt((s) => ({ ...s, q1: e.target.checked }))}
            />
            Confirmo que revisé la hora y la ventana antes de continuar.
          </label>
        </div>

        {/* Q2 */}
        <div style={Q_CARD}>
          <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginBottom: 4 }}>Paso 2</div>
          <div style={{ color: C.textPrimary, fontWeight: 600, marginBottom: 8 }}>
            ¿Hay un nivel significativo?
          </div>
          <div style={{ display: 'flex', gap: S.sm, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => toggleYesNo('q2', true)}
              style={btnChoice(st.q2 === true, C.positive, C.positiveBg, C.positiveBorder)}
            >
              Sí
            </button>
            <button
              type="button"
              onClick={() => toggleYesNo('q2', false)}
              style={btnChoice(st.q2 === false, C.negative, C.negativeBg, C.negativeBorder)}
            >
              No
            </button>
          </div>
        </div>

        {/* Q3 */}
        <div style={Q_CARD}>
          <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginBottom: 4 }}>Paso 3</div>
          <div style={{ color: C.textPrimary, fontWeight: 600, marginBottom: 8 }}>
            ¿Hubo reacción clara (no solo un toque)?
          </div>
          <div style={{ display: 'flex', gap: S.sm, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => toggleYesNo('q3', true)}
              style={btnChoice(st.q3 === true, C.positive, C.positiveBg, C.positiveBorder)}
            >
              Sí
            </button>
            <button
              type="button"
              onClick={() => toggleYesNo('q3', false)}
              style={btnChoice(st.q3 === false, C.negative, C.negativeBg, C.negativeBorder)}
            >
              No
            </button>
          </div>
        </div>

        {/* Q4 */}
        <div style={Q_CARD}>
          <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginBottom: 4 }}>Paso 4</div>
          <div style={{ color: C.textPrimary, fontWeight: 600, marginBottom: 8 }}>
            ¿La tesis es alcista o bajista?
          </div>
          <div style={{ display: 'flex', gap: S.sm, flexWrap: 'wrap' }}>
            {(['alcista', 'bajista'] as const).map((v) => (
              <button
                key={v}
                type="button"
                onClick={() => setSt((s) => ({ ...s, q4: s.q4 === v ? null : v }))}
                style={btnChoice(st.q4 === v, C.accentLight, C.accentGlow, C.accentBorder)}
              >
                {v.charAt(0).toUpperCase() + v.slice(1)}
              </button>
            ))}
          </div>
        </div>

        {/* Q5 */}
        <div style={Q_CARD}>
          <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginBottom: 4 }}>Paso 5</div>
          <div style={{ color: C.textPrimary, fontWeight: 600, marginBottom: 8 }}>
            ¿Está definida la invalidación?
          </div>
          <div style={{ display: 'flex', gap: S.sm, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => toggleYesNo('q5', true)}
              style={btnChoice(st.q5 === true, C.positive, C.positiveBg, C.positiveBorder)}
            >
              Sí
            </button>
            <button
              type="button"
              onClick={() => toggleYesNo('q5', false)}
              style={btnChoice(st.q5 === false, C.negative, C.negativeBg, C.negativeBorder)}
            >
              No
            </button>
          </div>
        </div>

        {/* Q6 */}
        <div style={Q_CARD}>
          <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginBottom: 4 }}>Paso 6</div>
          <div style={{ color: C.textPrimary, fontWeight: 600, marginBottom: 8 }}>
            ¿El contrato coincide con la ventana (0DTE o 3DTE)?
          </div>
          <div style={{ display: 'flex', gap: S.sm, flexWrap: 'wrap' }}>
            {([
              { v: '0dte', label: '0DTE' },
              { v: '3dte', label: '3DTE' },
            ] as const).map(({ v, label }) => (
              <button
                key={v}
                type="button"
                onClick={() => setSt((s) => ({ ...s, q6: s.q6 === v ? null : v }))}
                style={btnChoice(st.q6 === v, C.accentLight, C.accentGlow, C.accentBorder)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Q7 */}
        <div style={Q_CARD}>
          <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginBottom: 4 }}>Paso 7</div>
          <div style={{ color: C.textPrimary, fontWeight: 600, marginBottom: 8 }}>
            ¿Es día de evento importante (CPI, FOMC, NFP, OPEX)?
          </div>
          <select
            value={st.q7}
            onChange={(e) => setSt((s) => ({ ...s, q7: e.target.value as EventDay }))}
            style={{
              padding: '10px 12px',
              borderRadius: R.md,
              border: `1px solid ${C.border}`,
              background: C.bgInput,
              color: C.textPrimary,
              fontFamily: F.family,
              fontSize: F.sizeSm,
              minWidth: 220,
            }}
          >
            <option value="none">No / No lo sé con certeza</option>
            <option value="cpi">CPI</option>
            <option value="fomc">FOMC</option>
            <option value="nfp">NFP</option>
            <option value="opex">OPEX</option>
          </select>
        </div>

        {/* Q8 */}
        <div style={Q_CARD}>
          <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginBottom: 4 }}>Paso 8</div>
          <div style={{ color: C.textPrimary, fontWeight: 600, marginBottom: 8 }}>
            ¿La fórmula de sizing da ≥ 1 contrato?
          </div>
          <div style={{ fontSize: F.sizeSm, color: C.textSecondary }}>
            Resultado actual:{' '}
            <span style={{ fontFamily: F.mono, color: sizingInsufficient ? C.warning : C.positive }}>
              {sizingInsufficient ? 'No (0 contratos)' : `${sizingContracts} contrato(s)`}
            </span>
            . Usa la calculadora arriba para ajustar tamaño de cuenta, % de riesgo, premium y stop.
          </div>
        </div>
      </div>

      {/* Resultado final */}
      <div
        style={{
          marginTop: S.xl,
          padding: S.lg,
          borderRadius: R.lg,
          border: `2px solid ${allowed ? C.positiveBorder : C.negativeBorder}`,
          background: allowed ? C.positiveBg : C.negativeBg,
        }}
      >
        <div style={{ fontSize: F.sizeXs, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
          Resultado
        </div>
        <div
          style={{
            marginTop: 8,
            fontSize: F.sizeXl,
            fontWeight: 800,
            color: allowed ? C.positive : C.negative,
          }}
        >
          {allowed ? 'Trade permitido' : 'No Trade'}
        </div>
        {!allowed && evaluation.length > 0 && (
          <ul
            style={{
              margin: `${S.sm} 0 0`,
              paddingLeft: 20,
              color: C.textSecondary,
              fontSize: F.sizeSm,
              lineHeight: 1.6,
            }}
          >
            {evaluation.map((m, i) => (
              <li key={i}>Motivo: {m}</li>
            ))}
          </ul>
        )}
        {allowed && (
          <div style={{ marginTop: S.sm, fontSize: F.sizeSm, color: C.textSecondary, lineHeight: 1.5 }}>
            Todos los pasos están marcados. Aun así, aplica tu gestión de riesgo y el plan diario antes de
            ejecutar cualquier operación.
          </div>
        )}
      </div>
    </div>
  );
}

function btnChoice(active: boolean, color: string, bg: string, border: string): React.CSSProperties {
  return {
    padding: '8px 14px',
    borderRadius: R.md,
    border: `1px solid ${active ? border : C.border}`,
    background: active ? bg : 'transparent',
    color: active ? color : C.textSecondary,
    cursor: 'pointer',
    fontSize: F.sizeSm,
    fontFamily: F.family,
    fontWeight: active ? 600 : 400,
  };
}
