'use client';

import { useEffect, useMemo, useState } from 'react';
import { colors as C, radius as R, font as F, spacing as S } from '@/src/utils/webTheme';
import { computeSpySizing } from '@/src/lib/spyTiming/sizing';

const STORAGE_KEY = 'prospector_spy_daily_worksheet_v1';

export interface DailyWorksheet {
  date: string;
  keyLevels: string;
  isEventDay: boolean;
  eventNote: string;
  invalidation0dte: string;
  targetExit0dte: string;
  maxMorningTrades: string;
  hardCutoff0dte: string;
  use3dteCondition: string;
  invalidation3dte: string;
  dailyLossCap: string;
  greenDayStop: string;
  maxSpreadCents: string;
  sizingAccount: string;
  sizingRiskPct: string;
  sizingPremium: string;
  sizingStopPct: string;
}

const emptyWorksheet = (): DailyWorksheet => ({
  date: new Date().toISOString().slice(0, 10),
  keyLevels: '',
  isEventDay: false,
  eventNote: '',
  invalidation0dte: '',
  targetExit0dte: '',
  maxMorningTrades: '',
  hardCutoff0dte: '',
  use3dteCondition: '',
  invalidation3dte: '',
  dailyLossCap: '',
  greenDayStop: '',
  maxSpreadCents: '',
  sizingAccount: '10000',
  sizingRiskPct: '1',
  sizingPremium: '2.5',
  sizingStopPct: '20',
});

function loadWorksheet(): DailyWorksheet {
  if (typeof window === 'undefined') return emptyWorksheet();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyWorksheet();
    const parsed = JSON.parse(raw) as Partial<DailyWorksheet>;
    return { ...emptyWorksheet(), ...parsed };
  } catch {
    return emptyWorksheet();
  }
}

export default function SpyDailyWorksheet() {
  const [w, setW] = useState<DailyWorksheet>(emptyWorksheet);
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => {
    setW(loadWorksheet());
  }, []);

  const sizing = useMemo(() => {
    return computeSpySizing({
      accountSize: parseFloat((w.sizingAccount || '').replace(/,/g, '')),
      riskPct: parseFloat(w.sizingRiskPct || '0'),
      premium: parseFloat(w.sizingPremium || '0'),
      stopPct: parseFloat(w.sizingStopPct || '0'),
    });
  }, [w.sizingAccount, w.sizingRiskPct, w.sizingPremium, w.sizingStopPct]);

  const save = () => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(w));
      setSavedAt(new Date().toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit' }));
    } catch {
      setSavedAt(null);
    }
  };

  const inputStyle: React.CSSProperties = {
    width: '100%',
    padding: '10px 12px',
    borderRadius: R.md,
    border: `1px solid ${C.border}`,
    background: C.bgInput,
    color: C.textPrimary,
    fontFamily: F.family,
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

  const field = (label: string, node: React.ReactNode) => (
    <div key={label}>
      <label style={labelStyle}>{label}</label>
      {node}
    </div>
  );

  return (
    <div
      style={{
        borderRadius: R.xl,
        border: `1px solid ${C.border}`,
        background: C.bgCard,
        padding: S.xl,
      }}
    >
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          gap: S.md,
          marginBottom: S.lg,
        }}
      >
        <div>
          <h3 style={{ margin: 0, color: C.textPrimary, fontSize: F.sizeLg, fontWeight: 700 }}>
            Daily Worksheet (Pre-Market)
          </h3>
          <p style={{ margin: `${S.xs} 0 0`, color: C.textMuted, fontSize: F.sizeSm }}>
            Se guarda en este navegador (localStorage). Completa antes de la sesión.
          </p>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: S.sm }}>
          {savedAt && (
            <span style={{ fontSize: F.sizeXs, color: C.positive }}>Guardado {savedAt}</span>
          )}
          <button
            type="button"
            onClick={save}
            style={{
              padding: '8px 16px',
              borderRadius: R.md,
              border: 'none',
              background: C.accent,
              color: '#000',
              fontWeight: 600,
              cursor: 'pointer',
              fontFamily: F.family,
            }}
          >
            Guardar
          </button>
        </div>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))',
          gap: S.lg,
        }}
      >
        {field(
          'Fecha',
          <input
            type="date"
            value={w.date}
            onChange={(e) => setW((p) => ({ ...p, date: e.target.value }))}
            style={inputStyle}
          />
        )}
        {field(
          '¿Es día de evento importante?',
          <label style={{ display: 'flex', alignItems: 'center', gap: S.sm, color: C.textSecondary, fontSize: F.sizeSm }}>
            <input
              type="checkbox"
              checked={w.isEventDay}
              onChange={(e) => setW((p) => ({ ...p, isEventDay: e.target.checked }))}
            />
            Sí (CPI/FOMC/NFP/OPEX u otro crítico)
          </label>
        )}
        {field(
          'Nota de evento (opcional)',
          <input
            value={w.eventNote}
            onChange={(e) => setW((p) => ({ ...p, eventNote: e.target.value }))}
            placeholder="Ej. FOMC 14:00 ET"
            style={inputStyle}
          />
        )}
        <div style={{ gridColumn: '1 / -1' }}>
          {field(
            'Niveles clave del día',
            <textarea
              value={w.keyLevels}
              onChange={(e) => setW((p) => ({ ...p, keyLevels: e.target.value }))}
              rows={3}
              placeholder="Soportes, resistencias, VWAP, niveles del día anterior…"
              style={{ ...inputStyle, resize: 'vertical' }}
            />
          )}
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          {field(
            'Invalidación 0DTE',
            <textarea
              value={w.invalidation0dte}
              onChange={(e) => setW((p) => ({ ...p, invalidation0dte: e.target.value }))}
              rows={2}
              style={{ ...inputStyle, resize: 'vertical' }}
            />
          )}
        </div>
        {field(
          'Target / Exit 0DTE',
          <textarea
            value={w.targetExit0dte}
            onChange={(e) => setW((p) => ({ ...p, targetExit0dte: e.target.value }))}
            rows={2}
            style={{ ...inputStyle, resize: 'vertical' }}
          />
        )}
        {field(
          'Máximo de trades en la mañana',
          <input
            value={w.maxMorningTrades}
            onChange={(e) => setW((p) => ({ ...p, maxMorningTrades: e.target.value }))}
            style={inputStyle}
          />
        )}
        {field(
          'Corte duro para nuevos 0DTE',
          <input
            value={w.hardCutoff0dte}
            onChange={(e) => setW((p) => ({ ...p, hardCutoff0dte: e.target.value }))}
            placeholder="Ej. 11:15 ET"
            style={inputStyle}
          />
        )}
        <div style={{ gridColumn: '1 / -1' }}>
          {field(
            'Qué debe ser verdad para usar 3DTE',
            <textarea
              value={w.use3dteCondition}
              onChange={(e) => setW((p) => ({ ...p, use3dteCondition: e.target.value }))}
              rows={2}
              style={{ ...inputStyle, resize: 'vertical' }}
            />
          )}
        </div>
        <div style={{ gridColumn: '1 / -1' }}>
          {field(
            'Invalidación 3DTE',
            <textarea
              value={w.invalidation3dte}
              onChange={(e) => setW((p) => ({ ...p, invalidation3dte: e.target.value }))}
              rows={2}
              style={{ ...inputStyle, resize: 'vertical' }}
            />
          )}
        </div>
        {field(
          'Daily Loss Cap (USD)',
          <input
            value={w.dailyLossCap}
            onChange={(e) => setW((p) => ({ ...p, dailyLossCap: e.target.value }))}
            placeholder="Ej. 500"
            style={inputStyle}
          />
        )}
        {field(
          'Green Day Stop (USD)',
          <input
            value={w.greenDayStop}
            onChange={(e) => setW((p) => ({ ...p, greenDayStop: e.target.value }))}
            placeholder="Ej. 300 (dejar de operar)"
            style={inputStyle}
          />
        )}
        {field(
          'Max spread aceptable (centavos)',
          <input
            value={w.maxSpreadCents}
            onChange={(e) => setW((p) => ({ ...p, maxSpreadCents: e.target.value }))}
            placeholder="Ej. 10"
            style={inputStyle}
          />
        )}
      </div>

      <div
        style={{
          marginTop: S.xl,
          padding: S.lg,
          borderRadius: R.lg,
          background: C.bgElevated,
          border: `1px solid ${C.border}`,
        }}
      >
        <div style={{ fontSize: F.sizeSm, fontWeight: 600, color: C.textPrimary, marginBottom: S.md }}>
          Contratos que devuelve la fórmula (resumen)
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))',
            gap: S.md,
          }}
        >
          <div>
            <div style={labelStyle}>Cuenta</div>
            <input
              value={w.sizingAccount}
              onChange={(e) => setW((p) => ({ ...p, sizingAccount: e.target.value }))}
              style={inputStyle}
            />
          </div>
          <div>
            <div style={labelStyle}>% riesgo</div>
            <input
              value={w.sizingRiskPct}
              onChange={(e) => setW((p) => ({ ...p, sizingRiskPct: e.target.value }))}
              style={inputStyle}
            />
          </div>
          <div>
            <div style={labelStyle}>Premium</div>
            <input
              value={w.sizingPremium}
              onChange={(e) => setW((p) => ({ ...p, sizingPremium: e.target.value }))}
              style={inputStyle}
            />
          </div>
          <div>
            <div style={labelStyle}>% stop</div>
            <input
              value={w.sizingStopPct}
              onChange={(e) => setW((p) => ({ ...p, sizingStopPct: e.target.value }))}
              style={inputStyle}
            />
          </div>
        </div>
        <div style={{ marginTop: S.md, fontSize: F.sizeSm, color: C.textSecondary }}>
          Contratos sugeridos:{' '}
          <span style={{ fontFamily: F.mono, fontWeight: 700, color: sizing.insufficient ? C.warning : C.positive }}>
            {sizing.insufficient ? '0 (insuficiente)' : sizing.contracts}
          </span>
          {' · '}Riesgo por contrato: {sizing.riskPerContract.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}
        </div>
      </div>
    </div>
  );
}
