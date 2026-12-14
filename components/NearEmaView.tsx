'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { colors as C, radius as R, font as F, spacing as S } from '@/src/utils/webTheme';
import { PROFILES, type TraderProfile } from '@/src/lib/navigation/profiles';
import {
  classifyEma,
  nearestMetric,
  type EmaMetric,
  type EmaPeriod,
  type NearEmaRow,
  type NearEmaSignal,
} from '@/src/lib/nearEma/nearEma';

interface NearEmaResponse {
  asOf: number;
  universe: { mode: 'liquid' | 'custom'; requested: number; scanned: number; limit: number };
  config: { periods: EmaPeriod[]; thresholdPct: number; crossLookback: number; slopeLookback: number };
  rows: NearEmaRow[];
  errors: { symbol: string; error: string }[];
  notes: string[];
  cached?: boolean;
}

type Focus = 'any' | EmaPeriod;
type Mode = 'near' | 'cross' | 'all';
type SortKey = 'nearest' | 'ema8' | 'ema21' | 'ema50' | 'ema200' | 'change' | 'symbol';

interface DerivedRow {
  row: NearEmaRow;
  focus: EmaMetric | null;
  signal: NearEmaSignal;
}

const PROFILES_WITH_EMA: Record<TraderProfile, { focus: EmaPeriod; threshold: number }> = {
  day: { focus: 8, threshold: 0.75 },
  swing: { focus: 21, threshold: 1.5 },
  position: { focus: 50, threshold: 2 },
  longterm: { focus: 200, threshold: 3 },
};

const PRESETS: { id: string; label: string; mode: Mode; focus: Focus }[] = [
  { id: 'near-any', label: 'Cerca (cualquiera)', mode: 'near', focus: 'any' },
  { id: 'near-8', label: 'Cerca EMA8', mode: 'near', focus: 8 },
  { id: 'near-21', label: 'Cerca EMA21', mode: 'near', focus: 21 },
  { id: 'near-50', label: 'Cerca EMA50', mode: 'near', focus: 50 },
  { id: 'near-200', label: 'Cerca EMA200', mode: 'near', focus: 200 },
  { id: 'cross', label: 'Cruce reciente (≤3 ses.)', mode: 'cross', focus: 'any' },
  { id: 'all', label: 'Todo', mode: 'all', focus: 'any' },
];

function fmtPct(n: number | null | undefined, digits = 1): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return `${n >= 0 ? '+' : ''}${n.toFixed(digits)}%`;
}

function fmtTime(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function metricOf(row: NearEmaRow, period: EmaPeriod): EmaMetric | null {
  return row.emas.find((m) => m.period === period) ?? null;
}

function num(v: number | null | undefined): number | null {
  return v != null && Number.isFinite(v) ? v : null;
}

export default function NearEmaView({
  profile = 'swing',
  onSelectSymbol,
}: {
  profile?: TraderProfile;
  onSelectSymbol?: (symbol: string) => void;
}) {
  const defaults = PROFILES_WITH_EMA[profile];
  const [data, setData] = useState<NearEmaResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState(120);
  const [threshold, setThreshold] = useState(defaults.threshold);
  const [focus, setFocus] = useState<Focus>('any');
  const [mode, setMode] = useState<Mode>('near');
  const [signalFilter, setSignalFilter] = useState<'all' | NearEmaSignal>('all');
  const [sortKey, setSortKey] = useState<SortKey>('nearest');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    setThreshold(PROFILES_WITH_EMA[profile].threshold);
  }, [profile]);

  const load = useCallback(
    async (refresh = false) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        params.set('limit', String(limit));
        if (refresh) params.set('refresh', '1');
        const res = await fetch(`/api/near-emas?${params.toString()}`);
        const json = await res.json();
        if (json && !json.error) setData(json);
        else setError(json?.error || 'Sin datos');
      } catch {
        setError('Error cargando el screener de EMAs');
      } finally {
        setLoading(false);
      }
    },
    [limit],
  );

  useEffect(() => {
    load();
  }, [load]);

  const derived = useMemo<DerivedRow[]>(() => {
    const rows = data?.rows ?? [];
    return rows.map((row) => {
      let fm: EmaMetric | null;
      if (focus !== 'any') {
        fm = metricOf(row, focus);
      } else if (mode === 'cross') {
        // En modo cruce mostramos la EMA que cruzó más recientemente (si hay).
        fm =
          [...row.emas]
            .filter((m) => m.crossedSessionsAgo != null)
            .sort((a, b) => (a.crossedSessionsAgo as number) - (b.crossedSessionsAgo as number))[0] ??
          nearestMetric(row.emas);
      } else {
        fm = nearestMetric(row.emas);
      }
      return { row, focus: fm, signal: classifyEma(fm, threshold) };
    });
  }, [data, focus, mode, threshold]);

  const rows = useMemo(() => {
    let list = derived;
    if (mode === 'near') {
      list = list.filter((d) =>
        focus === 'any'
          ? d.row.emas.some((m) => m.distPct != null && Math.abs(m.distPct) <= threshold)
          : d.focus?.distPct != null && Math.abs(d.focus.distPct) <= threshold,
      );
    } else if (mode === 'cross') {
      list = list.filter((d) =>
        focus === 'any'
          ? d.row.emas.some((m) => m.crossedSessionsAgo != null)
          : d.focus?.crossedSessionsAgo != null,
      );
    }
    if (signalFilter !== 'all') list = list.filter((d) => d.signal === signalFilter);

    const dir = sortDir === 'asc' ? 1 : -1;
    const value = (d: DerivedRow): number | null => {
      switch (sortKey) {
        case 'nearest':
          return d.row.nearest ? Math.abs(d.row.nearest.distPct) : null;
        case 'ema8':
          return num(metricOf(d.row, 8)?.distPct);
        case 'ema21':
          return num(metricOf(d.row, 21)?.distPct);
        case 'ema50':
          return num(metricOf(d.row, 50)?.distPct);
        case 'ema200':
          return num(metricOf(d.row, 200)?.distPct);
        case 'change':
          return d.row.changePct;
        default:
          return null;
      }
    };
    if (sortKey === 'symbol') {
      return [...list].sort((a, b) => a.row.symbol.localeCompare(b.row.symbol) * dir);
    }
    return [...list].sort((a, b) => {
      const av = value(a);
      const bv = value(b);
      if (av == null && bv == null) return 0;
      if (av == null) return 1;
      if (bv == null) return -1;
      const cmp = sortKey === 'change' ? av - bv : Math.abs(av) - Math.abs(bv);
      return cmp * dir;
    });
  }, [derived, focus, mode, signalFilter, sortDir, sortKey, threshold]);

  const nearCount = useMemo(
    () =>
      derived.filter((d) =>
        d.row.emas.some((m) => m.distPct != null && Math.abs(m.distPct) <= threshold),
      ).length,
    [derived, threshold],
  );

  const setSort = (key: SortKey) => {
    if (sortKey === key) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortKey(key);
      setSortDir(key === 'change' ? 'desc' : 'asc');
    }
  };

  const activePreset = PRESETS.find((p) => p.mode === mode && p.focus === focus)?.id ?? null;

  const applyPreset = (p: (typeof PRESETS)[number]) => {
    setMode(p.mode);
    setFocus(p.focus);
    setSignalFilter('all');
    if (p.mode === 'near') {
      setSortKey(p.focus === 'any' ? 'nearest' : (`ema${p.focus}` as SortKey));
      setSortDir('asc');
    } else if (p.mode === 'cross') {
      setSortKey('nearest');
      setSortDir('asc');
    }
  };

  const signalMeta = (s: NearEmaSignal) => {
    switch (s) {
      case 'cross_up':
        return { label: 'Cruce ↑', color: C.positive, bg: C.positiveBg, border: C.positiveBorder };
      case 'cross_down':
        return { label: 'Cruce ↓', color: C.negative, bg: C.negativeBg, border: C.negativeBorder };
      case 'near_above':
        return { label: 'Cerca ↑', color: C.positive, bg: C.positiveBg, border: C.positiveBorder };
      case 'near_below':
        return { label: 'Cerca ↓', color: C.negative, bg: C.negativeBg, border: C.negativeBorder };
      case 'above':
        return { label: 'Sobre', color: C.positive, bg: 'transparent', border: C.border };
      case 'below':
        return { label: 'Bajo', color: C.negative, bg: 'transparent', border: C.border };
      default:
        return { label: '—', color: C.textMuted, bg: 'transparent', border: C.border };
    }
  };

  const stackMeta = (stack: NearEmaRow['stack']) => {
    switch (stack) {
      case 'up':
        return { label: '↑ Alcista', color: C.positive };
      case 'down':
        return { label: '↓ Bajista', color: C.negative };
      case 'mixed':
        return { label: '~ Mixta', color: C.warning };
      default:
        return { label: '—', color: C.textMuted };
    }
  };

  const HeadCell = ({
    label,
    k,
    align = 'right',
    width,
  }: {
    label: string;
    k: SortKey;
    align?: 'left' | 'right' | 'center';
    width?: number;
  }) => (
    <th
      onClick={() => setSort(k)}
      style={{
        position: 'sticky',
        top: 0,
        zIndex: 2,
        background: C.bgElevated,
        color: sortKey === k ? C.accentLight : C.textSecondary,
        fontSize: F.sizeXs,
        fontWeight: 600,
        textAlign: align,
        padding: '7px 8px',
        cursor: 'pointer',
        whiteSpace: 'nowrap',
        borderBottom: `1px solid ${C.border}`,
        minWidth: width,
      }}
    >
      {label}
      {sortKey === k ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''}
    </th>
  );

  const cell: React.CSSProperties = {
    padding: '6px 8px',
    fontSize: F.sizeSm,
    whiteSpace: 'nowrap',
    borderBottom: `1px solid ${C.border}`,
  };

  const emaCell = (row: NearEmaRow, period: EmaPeriod) => {
    const m = metricOf(row, period);
    if (!m || m.value == null || m.distPct == null) {
      return (
        <td style={{ ...cell, textAlign: 'right', color: C.textMuted }} title={`EMA${period}: sin historia suficiente`}>
          —
        </td>
      );
    }
    const near = Math.abs(m.distPct) <= threshold;
    const color = m.distPct >= 0 ? C.positive : C.negative;
    return (
      <td
        style={{
          ...cell,
          textAlign: 'right',
          background: near ? C.bgElevated : 'transparent',
          borderLeft: near ? `2px solid ${C.accentBorder}` : undefined,
        }}
        title={`EMA${period} = ${m.value.toFixed(2)} · pendiente 5d ${fmtPct(m.slopePct)}${m.crossToday ? ` · cruce ${m.crossToday === 'up' ? 'alcista' : 'bajista'} hoy` : ''}`}
      >
        <div style={{ color: C.textPrimary, fontWeight: near ? 700 : 500 }}>{m.value.toFixed(2)}</div>
        <div style={{ fontSize: 10, color, fontWeight: 600 }}>{fmtPct(m.distPct)}</div>
      </td>
    );
  };

  return (
    <div style={{ padding: S.lg, maxWidth: 1500, margin: '0 auto', width: '100%' }}>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: S.md,
          marginBottom: S.md,
        }}
      >
        <div>
          <h2 style={{ margin: 0, fontSize: F.sizeXxl, fontWeight: 700, color: C.textPrimary }}>
            Cerca de EMAs
          </h2>
          <div style={{ fontSize: F.sizeSm, color: C.textSecondary }}>
            Precio cerca o cruzando las medias exponenciales de 8 / 21 / 50 / 200 · S&P 500 y Nasdaq
          </div>
        </div>
        <div style={{ display: 'flex', gap: S.sm, alignItems: 'center' }}>
          {data && (
            <span style={{ fontSize: F.sizeXs, color: C.textMuted }}>
              {rows.length} resultados · {nearCount} cerca de alguna EMA (≤{threshold}%) ·{' '}
              {data.universe.scanned} de {data.universe.requested} escaneados · {fmtTime(data.asOf)}
            </span>
          )}
          <button
            onClick={() => setShowHelp((v) => !v)}
            style={{
              background: showHelp ? C.accent : 'transparent',
              color: showHelp ? '#06231f' : C.accent,
              border: `1px solid ${C.accentBorder}`,
              borderRadius: R.full,
              padding: '5px 14px',
              fontSize: F.sizeSm,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {showHelp ? '✕ Cerrar ayuda' : '? Cómo usar'}
          </button>
          <button
            onClick={() => load(true)}
            disabled={loading}
            style={{
              background: C.accent,
              color: '#06231f',
              border: 'none',
              borderRadius: R.sm,
              padding: '6px 14px',
              fontWeight: 700,
              cursor: loading ? 'wait' : 'pointer',
              fontSize: F.sizeSm,
              opacity: loading ? 0.7 : 1,
            }}
          >
            {loading ? '…' : '↻ Actualizar'}
          </button>
        </div>
      </div>

      {showHelp && (
        <div
          style={{
            background: C.bgCard,
            border: `1px solid ${C.border}`,
            borderRadius: R.md,
            padding: S.md,
            marginBottom: S.md,
            fontSize: F.sizeSm,
            color: C.textSecondary,
            lineHeight: 1.6,
          }}
        >
          <b style={{ color: C.textPrimary }}>Cómo leer la tabla</b>
          <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
            <li>
              <b>EMA8/21/50/200</b>: media móvil exponencial del cierre. Precio por encima = distancia
              positiva (verde); por debajo = negativa (rojo). La celda se resalta cuando la distancia
              absoluta es ≤ el umbral (cerca).
            </li>
            <li>
              <b>Cruce</b>: el cierre cambió de lado respecto a la EMA frente a la vela anterior. Se
              buscan cruces en las últimas 3 sesiones; «Cruce ↑» = recuperó la EMA, «Cruce ↓» = la perdió.
            </li>
            <li>
              <b>Stack</b>: orden de las medias. ↑ Alcista = EMA8 &gt; EMA21 &gt; EMA50 &gt; EMA200; ↓
              Bajista = orden inverso; ~ Mixta = sin alineación clara.
            </li>
            <li>
              <b>Lista</b>: universo curado de grandes líquidas (no es la composición oficial de los
              índices). Datos diarios de Yahoo; durante la sesión la última vela puede ser la de hoy en
              curso.
            </li>
          </ul>
          <div style={{ marginTop: 6, color: C.textMuted }}>
            La cercanía a una EMA es contexto técnico, no una señal de compra o venta. Elige el umbral
            según tu horizonte: day traders suelen mirar EMA8/21 con 0.5–1%; swing, EMA21/50 con 1–2%;
            largo plazo, EMA200 con 2–4%.
          </div>
        </div>
      )}

      <div
        style={{
          fontSize: F.sizeXs,
          color: C.textMuted,
          background: C.bgInput,
          border: `1px solid ${C.border}`,
          borderRadius: R.sm,
          padding: '6px 10px',
          marginBottom: S.md,
        }}
      >
        Universo: {data?.universe.mode === 'custom' ? 'lista personalizada' : `${data?.universe.requested ?? '—'} grandes líquidas (S&P 500 + Nasdaq)`}. Datos diarios de Yahoo; la EMA200 necesita ~200 sesiones de historia. No es asesoramiento financiero.
      </div>

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: S.sm }}>
        {PRESETS.map((p) => (
          <button
            key={p.id}
            onClick={() => applyPreset(p)}
            style={{
              background: activePreset === p.id ? C.accent : C.bgInput,
              color: activePreset === p.id ? '#06231f' : C.textSecondary,
              border: `1px solid ${activePreset === p.id ? C.accent : C.border}`,
              borderRadius: R.sm,
              padding: '4px 10px',
              fontSize: F.sizeXs,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div
        style={{
          display: 'flex',
          gap: S.sm,
          flexWrap: 'wrap',
          alignItems: 'center',
          marginBottom: S.md,
          fontSize: F.sizeXs,
        }}
      >
        <label style={{ color: C.textSecondary, display: 'flex', alignItems: 'center', gap: 6 }}>
          Cerca ≤
          <input
            type="range"
            min={0.25}
            max={5}
            step={0.25}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
          />
          <b style={{ color: C.textPrimary, width: 40 }}>{threshold.toFixed(2)}%</b>
        </label>
        <label style={{ color: C.textSecondary, display: 'flex', alignItems: 'center', gap: 6 }}>
          EMA foco
          <select
            value={String(focus)}
            onChange={(e) => {
              const v = e.target.value;
              setFocus(v === 'any' ? 'any' : (Number(v) as EmaPeriod));
            }}
            style={{
              background: C.bgInput,
              color: C.textPrimary,
              border: `1px solid ${C.border}`,
              borderRadius: R.sm,
              padding: '4px 8px',
            }}
          >
            <option value="any">Cualquiera</option>
            <option value="8">EMA8</option>
            <option value="21">EMA21</option>
            <option value="50">EMA50</option>
            <option value="200">EMA200</option>
          </select>
        </label>
        <select
          value={signalFilter}
          onChange={(e) => {
            const v = e.target.value as 'all' | NearEmaSignal;
            setSignalFilter(v);
            if (v !== 'all') setMode('all');
          }}
          style={{
            background: C.bgInput,
            color: C.textPrimary,
            border: `1px solid ${C.border}`,
            borderRadius: R.sm,
            padding: '4px 8px',
          }}
        >
          <option value="all">Señal: todas</option>
          <option value="cross_up">Cruce alcista hoy</option>
          <option value="cross_down">Cruce bajista hoy</option>
          <option value="near_above">Cerca por encima</option>
          <option value="near_below">Cerca por debajo</option>
          <option value="above">Sobre la EMA</option>
          <option value="below">Bajo la EMA</option>
        </select>
        <label style={{ color: C.textSecondary, display: 'flex', alignItems: 'center', gap: 6 }}>
          Escanear
          <select
            value={limit}
            onChange={(e) => setLimit(Number(e.target.value))}
            style={{
              background: C.bgInput,
              color: C.textPrimary,
              border: `1px solid ${C.border}`,
              borderRadius: R.sm,
              padding: '4px 8px',
            }}
          >
            <option value={60}>60</option>
            <option value={120}>120</option>
            <option value={180}>180</option>
            <option value={200}>200</option>
          </select>
        </label>
        <button
          onClick={() => {
            setMode('near');
            setFocus('any');
            setSignalFilter('all');
            setThreshold(PROFILES_WITH_EMA[profile].threshold);
            setSortKey('nearest');
            setSortDir('asc');
          }}
          style={{
            background: 'transparent',
            color: C.textMuted,
            border: `1px solid ${C.border}`,
            borderRadius: R.sm,
            padding: '4px 10px',
            fontSize: F.sizeXs,
            cursor: 'pointer',
          }}
        >
          Restablecer
        </button>
        <span style={{ color: C.textMuted }}>
          {PROFILES[profile].icon} Perfil {PROFILES[profile].label}
        </span>
      </div>

      {error && <div style={{ color: C.negative, fontSize: F.sizeSm, marginBottom: S.sm }}>{error}</div>}

      <div
        style={{
          border: `1px solid ${C.border}`,
          borderRadius: R.md,
          overflow: 'auto',
          maxHeight: '70vh',
          background: C.bgCard,
        }}
      >
        <table style={{ borderCollapse: 'collapse', width: '100%', minWidth: 1120 }}>
          <thead>
            <tr>
              <th
                style={{
                  position: 'sticky',
                  top: 0,
                  left: 0,
                  zIndex: 3,
                  background: C.bgElevated,
                  color: sortKey === 'symbol' ? C.accentLight : C.textSecondary,
                  fontSize: F.sizeXs,
                  textAlign: 'left',
                  padding: '7px 8px',
                  borderBottom: `1px solid ${C.border}`,
                  minWidth: 110,
                  cursor: 'pointer',
                }}
                onClick={() => setSort('symbol')}
              >
                SYMBOL{sortKey === 'symbol' ? (sortDir === 'asc' ? ' ▲' : ' ▼') : ''}
              </th>
              <HeadCell label="PRECIO" k="change" />
              <HeadCell label="EMA8" k="ema8" />
              <HeadCell label="EMA21" k="ema21" />
              <HeadCell label="EMA50" k="ema50" />
              <HeadCell label="EMA200" k="ema200" />
              <HeadCell label="MÁS CERCANA" k="nearest" align="center" />
              <th
                style={{
                  position: 'sticky',
                  top: 0,
                  zIndex: 2,
                  background: C.bgElevated,
                  color: C.textSecondary,
                  fontSize: F.sizeXs,
                  fontWeight: 600,
                  textAlign: 'center',
                  padding: '7px 8px',
                  whiteSpace: 'nowrap',
                  borderBottom: `1px solid ${C.border}`,
                }}
              >
                SEÑAL
              </th>
              <th
                style={{
                  position: 'sticky',
                  top: 0,
                  zIndex: 2,
                  background: C.bgElevated,
                  color: C.textSecondary,
                  fontSize: F.sizeXs,
                  fontWeight: 600,
                  textAlign: 'center',
                  padding: '7px 8px',
                  whiteSpace: 'nowrap',
                  borderBottom: `1px solid ${C.border}`,
                }}
              >
                STACK
              </th>
            </tr>
          </thead>
          <tbody>
            {loading && rows.length === 0 && (
              <tr>
                <td colSpan={9} style={{ padding: S.xl, textAlign: 'center', color: C.textMuted, fontSize: F.sizeSm }}>
                  Descargando barras diarias y calculando EMAs… (puede tardar unos segundos)
                </td>
              </tr>
            )}
            {!loading && rows.length === 0 && (
              <tr>
                <td colSpan={9} style={{ padding: S.xl, textAlign: 'center', color: C.textMuted, fontSize: F.sizeSm }}>
                  Sin resultados con los filtros actuales. Prueba a subir el umbral o cambiar de EMA.
                </td>
              </tr>
            )}
            {rows.map((d) => {
              const r = d.row;
              const sm = signalMeta(d.signal);
              const st = stackMeta(r.stack);
              const near = r.nearest;
              return (
                <tr
                  key={r.symbol}
                  onClick={() => onSelectSymbol?.(r.symbol)}
                  title="Abrir análisis del símbolo"
                  style={{ cursor: onSelectSymbol ? 'pointer' : 'default' }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = C.bgCardHover)}
                  onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
                >
                  <td
                    style={{
                      ...cell,
                      position: 'sticky',
                      left: 0,
                      background: C.bgCard,
                      borderRight: `1px solid ${C.border}`,
                    }}
                  >
                    <div style={{ fontWeight: 700, color: C.textPrimary }}>{r.symbol}</div>
                    <div style={{ fontSize: 10, color: r.quality === 'full' ? C.textMuted : C.warning }}>
                      {r.quality === 'full' ? `${r.bars} sesiones` : 'historia parcial'}
                    </div>
                  </td>
                  <td style={{ ...cell, textAlign: 'right', color: C.textPrimary }}>
                    {r.price.toFixed(2)}
                    <span
                      style={{
                        marginLeft: 6,
                        fontSize: F.sizeXs,
                        color: (r.changePct ?? 0) >= 0 ? C.positive : C.negative,
                      }}
                    >
                      {fmtPct(r.changePct)}
                    </span>
                  </td>
                  {emaCell(r, 8)}
                  {emaCell(r, 21)}
                  {emaCell(r, 50)}
                  {emaCell(r, 200)}
                  <td style={{ ...cell, textAlign: 'center', color: C.textSecondary, fontSize: F.sizeXs }}>
                    {near ? (
                      <>
                        <b style={{ color: C.textPrimary }}>EMA{near.period}</b>
                        <div style={{ color: near.distPct >= 0 ? C.positive : C.negative, fontWeight: 600 }}>
                          {fmtPct(near.distPct)}
                        </div>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td style={{ ...cell, textAlign: 'center' }}>
                    <span
                      style={{
                        background: sm.bg,
                        color: sm.color,
                        border: `1px solid ${sm.border}`,
                        padding: '2px 6px',
                        borderRadius: R.sm,
                        fontSize: 10,
                        fontWeight: 700,
                      }}
                    >
                      {sm.label}
                    </span>
                    {d.focus?.crossedSessionsAgo != null && (
                      <div style={{ fontSize: 9, color: C.textMuted, marginTop: 2 }}>
                        {d.focus.crossedSessionsAgo === 0
                          ? `EMA${d.focus.period} hoy`
                          : `EMA${d.focus.period} hace ${d.focus.crossedSessionsAgo} ses.`}
                      </div>
                    )}
                  </td>
                  <td style={{ ...cell, textAlign: 'center', color: st.color, fontSize: F.sizeXs, fontWeight: 600 }}>
                    {st.label}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div style={{ marginTop: S.sm, fontSize: F.sizeXs, color: C.textMuted }}>
        Click en una fila para abrir el análisis del símbolo. La señal se calcula con el cierre de la
        última vela; durante la sesión ese cierre todavía puede cambiar.
      </div>
    </div>
  );
}
