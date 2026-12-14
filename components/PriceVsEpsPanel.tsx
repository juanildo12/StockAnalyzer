'use client';

import { useCallback, useEffect, useState } from 'react';
import { colors as C, radius as R, font as F, spacing as S } from '@/src/utils/webTheme';
import type {
  AnnualEpsVpsPoint,
  DataQualityCheck,
  PeStats,
  PriceVsEpsModel,
  PriceVsEpsSeriesPoint,
  ValuationScenario,
} from '@/src/lib/valuation/priceVsEps';
import type { RevenuePeModel } from '@/src/lib/valuation/revenuePe';
import RevenuePeChart from './RevenuePeChart';

type ApiResponse = PriceVsEpsModel & { revenuePe?: RevenuePeModel | null; updatedAt?: string; _cached?: boolean };
type RangeKey = '1Y' | '3Y' | '5Y' | '10Y' | 'MAX';

const RANGES: Array<{ key: RangeKey; label: string; years: number | null }> = [
  { key: '1Y', label: '1A', years: 1 },
  { key: '3Y', label: '3A', years: 3 },
  { key: '5Y', label: '5A', years: 5 },
  { key: '10Y', label: '10A', years: 10 },
  { key: 'MAX', label: 'MAX', years: null },
];

const VERDICT_META = {
  undervalued: { label: 'UNDERVALUED', color: C.positive, bg: C.positiveBg, border: C.positiveBorder },
  fair: { label: 'FAIRLY VALUED', color: C.warning, bg: C.warningBg, border: C.warningBorder },
  overvalued: { label: 'OVERVALUED', color: C.negative, bg: C.negativeBg, border: C.negativeBorder },
  unavailable: { label: 'SIN CLASIFICACIÓN', color: C.textMuted, bg: C.bgElevated, border: C.border },
};

const SCENARIO_COLORS = {
  bear: { color: C.negative, bg: C.negativeBg, border: C.negativeBorder },
  base: { color: C.accentLight, bg: C.accentGlow, border: C.accentBorder },
  bull: { color: C.positive, bg: C.positiveBg, border: C.positiveBorder },
};

const STATUS_META = {
  pass: { color: C.positive, label: 'OK' },
  warn: { color: C.warning, label: 'Aviso' },
  fail: { color: C.negative, label: 'Fallo' },
};

function fmtMoney(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return 'N/A';
  const abs = Math.abs(value);
  const digits = abs >= 100 ? 2 : abs >= 1 ? 2 : 3;
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

function fmtPct(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return 'N/A';
  return `${value >= 0 ? '+' : ''}${value.toFixed(digits)}%`;
}

function fmtMultiple(value: number | null | undefined, digits = 1): string {
  if (value == null || !Number.isFinite(value)) return 'N/A';
  return `${value.toFixed(digits)}x`;
}

function fmtDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  return date.toLocaleDateString('es', { month: 'short', day: 'numeric', year: '2-digit' });
}

function fmtLongDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  return date.toLocaleDateString('es', { month: 'short', day: 'numeric', year: 'numeric' });
}

function fmtYear(iso: string): string {
  return iso.slice(0, 4);
}

function fmtUpdated(value: string | undefined): string {
  if (!value) return 'sin fecha';
  return new Date(value).toLocaleString('es', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function addYears(iso: string, years: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCFullYear(date.getUTCFullYear() + years);
  return date.toISOString().slice(0, 10);
}

function filterRange(series: PriceVsEpsSeriesPoint[], range: RangeKey): PriceVsEpsSeriesPoint[] {
  if (series.length === 0) return [];
  const config = RANGES.find((item) => item.key === range);
  if (!config || config.years == null) return series;
  const last = series[series.length - 1].date;
  const cutoff = addYears(last, -config.years);
  return series.filter((point) => point.date >= cutoff);
}

function buildLinePath(
  points: PriceVsEpsSeriesPoint[],
  accessor: (point: PriceVsEpsSeriesPoint) => number | null,
  toX: (index: number) => number,
  toY: (value: number) => number
): string {
  let path = '';
  let drawing = false;
  points.forEach((point, index) => {
    const value = accessor(point);
    if (value == null || !Number.isFinite(value)) {
      drawing = false;
      return;
    }
    path += `${drawing ? 'L' : 'M'}${toX(index).toFixed(1)},${toY(value).toFixed(1)} `;
    drawing = true;
  });
  return path.trim();
}

function badgeStyle(color: string, bg: string, border: string) {
  return {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 5,
    padding: '4px 9px',
    borderRadius: R.full,
    background: bg,
    border: `1px solid ${border}`,
    color,
    fontSize: F.sizeXs,
    fontWeight: 700,
    letterSpacing: '0.04em',
    fontFamily: F.mono,
    whiteSpace: 'nowrap' as const,
  };
}

function Legend({ color, label, dashed, area }: { color: string; label: string; dashed?: boolean; area?: boolean }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: F.sizeXs, color: C.textMuted }}>
      <span style={{
        width: 16,
        height: area ? 8 : dashed ? 0 : 3,
        borderTop: dashed ? `2px dashed ${color}` : undefined,
        background: area ? `${color}33` : dashed ? 'transparent' : color,
        border: area ? `1px solid ${color}55` : undefined,
        borderRadius: area ? 2 : undefined,
        display: 'inline-block',
      }} />
      {label}
    </span>
  );
}

function Metric({
  label,
  value,
  sub,
  color,
}: {
  label: string;
  value: string;
  sub?: string;
  color?: string;
}) {
  return (
    <div style={{
      background: C.bgElevated,
      border: `1px solid ${C.border}`,
      borderRadius: R.lg,
      padding: `${S.sm} ${S.md}`,
      minWidth: 118,
      flex: '1 1 118px',
    }}>
      <div style={{ fontSize: F.sizeXs, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
        {label}
      </div>
      <div style={{ fontSize: F.sizeLg, fontWeight: 700, color: color || C.textPrimary, fontFamily: F.mono, marginTop: 2 }}>
        {value}
      </div>
      {sub && <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function RangeSelector({ value, onChange }: { value: RangeKey; onChange: (range: RangeKey) => void }) {
  return (
    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
      {RANGES.map((range) => (
        <button
          key={range.key}
          type="button"
          onClick={() => onChange(range.key)}
          style={{
            padding: '4px 9px',
            borderRadius: R.full,
            border: `1px solid ${value === range.key ? C.accentBorder : C.border}`,
            background: value === range.key ? C.accentGlow : 'transparent',
            color: value === range.key ? C.accentLight : C.textMuted,
            cursor: 'pointer',
            fontSize: F.sizeXs,
            fontFamily: F.mono,
          }}
        >
          {range.label}
        </button>
      ))}
    </div>
  );
}

function MainChart({
  series,
  range,
  onRange,
  referencePe,
}: {
  series: PriceVsEpsSeriesPoint[];
  range: RangeKey;
  onRange: (range: RangeKey) => void;
  referencePe: number | null;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const points = filterRange(series, range);
  const width = 960;
  const height = 340;
  const pad = { top: 18, right: 72, bottom: 32, left: 64 };
  const chartW = width - pad.left - pad.right;
  const chartH = height - pad.top - pad.bottom;

  if (points.length < 2) {
    return (
      <div style={{ padding: S.lg, color: C.textMuted, fontSize: F.sizeSm }}>
        No hay suficientes puntos para el rango seleccionado.
      </div>
    );
  }

  const fairValues = points.flatMap((point) => [
    point.fairBear,
    point.fairBase,
    point.fairBull,
  ]).filter((value): value is number => value != null && Number.isFinite(value));
  const allValues = [...points.map((point) => point.price), ...fairValues];
  const rawMin = Math.min(...allValues);
  const rawMax = Math.max(...allValues);
  const padding = (rawMax - rawMin) * 0.08 || Math.max(1, rawMax * 0.05);
  const min = Math.max(0, rawMin - padding);
  const max = rawMax + padding;

  const toX = (index: number) => pad.left + (index / Math.max(points.length - 1, 1)) * chartW;
  const toY = (value: number) => pad.top + chartH - ((value - min) / Math.max(max - min, 1)) * chartH;
  const pricePath = buildLinePath(points, (point) => point.price, toX, toY);
  const fairPath = buildLinePath(points, (point) => point.fairBase, toX, toY);
  const bullPath = buildLinePath(points, (point) => point.fairBull, toX, toY);
  const bearPath = buildLinePath(points, (point) => point.fairBear, toX, toY);

  const fairPoints = points
    .map((point, index) => ({ point, index }))
    .filter(({ point }) => point.fairBull != null && point.fairBear != null);
  const bandPath = fairPoints.length > 1
    ? [
        `M${toX(fairPoints[0].index).toFixed(1)},${toY(fairPoints[0].point.fairBull as number).toFixed(1)}`,
        ...fairPoints.slice(1).map(({ point, index }) => `L${toX(index).toFixed(1)},${toY(point.fairBull as number).toFixed(1)}`),
        ...[...fairPoints].reverse().map(({ point, index }) => `L${toX(index).toFixed(1)},${toY(point.fairBear as number).toFixed(1)}`),
        'Z',
      ].join(' ')
    : '';

  const gridValues = Array.from({ length: 5 }, (_, index) => min + ((max - min) * index) / 4);
  const activeIndex = hover != null ? hover : points.length - 1;
  const active = points[activeIndex];
  const activeDiff = active.fairBase != null ? ((active.price - active.fairBase) / active.fairBase) * 100 : null;
  const xPercent = (toX(activeIndex) / width) * 100;
  const markerStep = Math.max(1, Math.ceil(points.length / 70));
  const markers = points.filter((point, index) => index % markerStep === 0 && point.aboveFair != null);

  return (
    <div style={{ position: 'relative' }}>
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: S.md,
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: S.sm,
      }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: S.md, alignItems: 'center' }}>
          <Legend color={C.accentLight} label="Precio" />
          <Legend color={C.warning} label="Fair Value base" dashed />
          <Legend color={C.warning} label="Banda Bear–Bull" area />
          <Legend color={C.positive} label="Precio bajo valor" />
          <Legend color={C.negative} label="Precio sobre valor" />
        </div>
        <RangeSelector value={range} onChange={onRange} />
      </div>

      {hover != null && (
        <div style={{
          position: 'absolute',
          zIndex: 5,
          top: 42,
          left: xPercent < 60 ? `calc(${xPercent}% + 12px)` : `calc(${xPercent}% - 210px)`,
          width: 198,
          background: C.bgSidebar,
          border: `1px solid ${C.borderHover}`,
          borderRadius: R.md,
          padding: `${S.sm} ${S.md}`,
          boxShadow: '0 12px 30px rgba(0,0,0,0.4)',
          pointerEvents: 'none',
        }}>
          <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginBottom: 4 }}>{fmtLongDate(active.date)}</div>
          <TooltipRow label="Precio" value={fmtMoney(active.price)} />
          <TooltipRow label="EPS" value={fmtMoney(active.eps)} />
          <TooltipRow label="P/E" value={fmtMultiple(active.pe)} />
          <TooltipRow label="Fair Value" value={fmtMoney(active.fairBase)} />
          <TooltipRow label="Diferencia" value={fmtPct(activeDiff)} color={activeDiff == null ? undefined : activeDiff >= 0 ? C.positive : C.negative} />
        </div>
      )}

      <svg
        viewBox={`0 0 ${width} ${height}`}
        width="100%"
        style={{ display: 'block', overflow: 'visible', cursor: 'crosshair' }}
        onMouseMove={(event) => {
          const rect = event.currentTarget.getBoundingClientRect();
          const ratio = (event.clientX - rect.left) / rect.width;
          const chartX = ratio * width;
          const index = Math.round(((chartX - pad.left) / chartW) * (points.length - 1));
          setHover(Math.max(0, Math.min(points.length - 1, index)));
        }}
        onMouseLeave={() => setHover(null)}
      >
        {gridValues.map((value, index) => (
          <g key={`grid-${index}`}>
            <line
              x1={pad.left}
              y1={toY(value)}
              x2={pad.left + chartW}
              y2={toY(value)}
              stroke={C.border}
              strokeWidth={1}
              opacity={0.55}
            />
            <text x={pad.left - 8} y={toY(value) + 4} textAnchor="end" fill={C.textMuted} fontSize={10} fontFamily={F.mono}>
              {fmtMoney(value)}
            </text>
          </g>
        ))}

        {bandPath && <path d={bandPath} fill={C.warning} opacity={0.1} />}
        {bullPath && <path d={bullPath} fill="none" stroke={C.positive} strokeWidth={1} strokeDasharray="3 4" opacity={0.45} />}
        {bearPath && <path d={bearPath} fill="none" stroke={C.negative} strokeWidth={1} strokeDasharray="3 4" opacity={0.45} />}
        <path d={fairPath} fill="none" stroke={C.warning} strokeWidth={2} strokeDasharray="6 5" />
        <path d={pricePath} fill="none" stroke={C.accentLight} strokeWidth={2.5} strokeLinejoin="round" />

        {markers.map((point) => {
          const index = points.indexOf(point);
          return (
            <circle
              key={`marker-${point.date}`}
              cx={toX(index)}
              cy={toY(point.price)}
              r={2.2}
              fill={point.aboveFair ? C.negative : C.positive}
              opacity={0.85}
            />
          );
        })}

        <line
          x1={toX(activeIndex)}
          y1={pad.top}
          x2={toX(activeIndex)}
          y2={pad.top + chartH}
          stroke={C.textMuted}
          strokeWidth={1}
          strokeDasharray="3 4"
          opacity={0.65}
        />
        <circle cx={toX(activeIndex)} cy={toY(active.price)} r={4.5} fill={C.accentLight} stroke={C.bgCard} strokeWidth={2} />
        {active.fairBase != null && (
          <circle cx={toX(activeIndex)} cy={toY(active.fairBase)} r={4} fill={C.warning} stroke={C.bgCard} strokeWidth={2} />
        )}

        <text x={pad.left} y={height - 8} fill={C.textMuted} fontSize={10} fontFamily={F.mono}>
          {fmtDate(points[0].date)}
        </text>
        <text x={pad.left + chartW} y={height - 8} textAnchor="end" fill={C.textMuted} fontSize={10} fontFamily={F.mono}>
          {fmtDate(points[points.length - 1].date)}
        </text>

        {referencePe != null && active.fairBase != null && (
          <text x={pad.left + chartW + 8} y={toY(active.fairBase) + 4} fill={C.warning} fontSize={10} fontFamily={F.mono}>
            {fmtMoney(active.fairBase)}
          </text>
        )}
      </svg>

      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: S.md,
        justifyContent: 'space-between',
        marginTop: S.xs,
        fontSize: F.sizeXs,
        color: C.textMuted,
        fontFamily: F.mono,
      }}>
        <span>{fmtLongDate(active.date)}</span>
        <span>Precio {fmtMoney(active.price)} · Fair {fmtMoney(active.fairBase)} · {fmtPct(activeDiff)}</span>
      </div>
    </div>
  );
}

function TooltipRow({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: S.sm, fontSize: F.sizeXs, lineHeight: 1.6 }}>
      <span style={{ color: C.textMuted }}>{label}</span>
      <span style={{ color: color || C.textPrimary, fontFamily: F.mono }}>{value}</span>
    </div>
  );
}

function PeHistoryChart({
  series,
  range,
  medianPe,
  currentPe,
}: {
  series: PriceVsEpsSeriesPoint[];
  range: RangeKey;
  medianPe: number | null;
  currentPe: number | null;
}) {
  const points = filterRange(series, range).filter(
    (point) => point.pe != null && Number.isFinite(point.pe) && point.pe >= 3 && point.pe <= 200
  );

  if (points.length < 2) {
    return (
      <div style={{
        marginTop: S.md,
        borderTop: `1px solid ${C.divider}`,
        paddingTop: S.md,
        color: C.textMuted,
        fontSize: F.sizeSm,
      }}>
        P/E histórico: N/A para el rango seleccionado.
      </div>
    );
  }

  const width = 960;
  const height = 150;
  const pad = { top: 14, right: 72, bottom: 22, left: 64 };
  const chartW = width - pad.left - pad.right;
  const chartH = height - pad.top - pad.bottom;
  const values = points.map((point) => point.pe as number);
  if (medianPe != null) values.push(medianPe);
  if (currentPe != null) values.push(currentPe);
  const rawMin = Math.min(...values);
  const rawMax = Math.max(...values);
  const padding = (rawMax - rawMin) * 0.12 || Math.max(1, rawMax * 0.1);
  const min = Math.max(0, rawMin - padding);
  const max = rawMax + padding;
  const bothPoints = filterRange(series, range);
  const toX = (index: number) => pad.left + (index / Math.max(points.length - 1, 1)) * chartW;
  const toY = (value: number) => pad.top + chartH - ((value - min) / Math.max(max - min, 1)) * chartH;
  const path = buildLinePath(points, (point) => point.pe, toX, toY);

  return (
    <div style={{ marginTop: S.md, borderTop: `1px solid ${C.divider}`, paddingTop: S.md }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        gap: S.md,
        flexWrap: 'wrap',
        marginBottom: S.xs,
        fontSize: F.sizeXs,
        color: C.textMuted,
      }}>
        <span style={{ textTransform: 'uppercase', letterSpacing: '0.04em' }}>P/E histórico por sesión</span>
        <span style={{ fontFamily: F.mono }}>
          Actual {fmtMultiple(currentPe)} · Mediana {fmtMultiple(medianPe)} · {points.length} obs.
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} width="100%" style={{ display: 'block' }}>
        <line x1={pad.left} y1={toY(min)} x2={pad.left + chartW} y2={toY(min)} stroke={C.border} opacity={0.5} />
        <line x1={pad.left} y1={toY(max)} x2={pad.left + chartW} y2={toY(max)} stroke={C.border} opacity={0.5} />
        {medianPe != null && (
          <line
            x1={pad.left}
            y1={toY(medianPe)}
            x2={pad.left + chartW}
            y2={toY(medianPe)}
            stroke={C.warning}
            strokeWidth={1.5}
            strokeDasharray="5 4"
            opacity={0.8}
          />
        )}
        {currentPe != null && (
          <line
            x1={pad.left}
            y1={toY(currentPe)}
            x2={pad.left + chartW}
            y2={toY(currentPe)}
            stroke={C.accentLight}
            strokeWidth={1.5}
            opacity={0.9}
          />
        )}
        <path d={path} fill="none" stroke={C.info} strokeWidth={2} />
        <text x={pad.left - 8} y={toY(max) + 4} textAnchor="end" fill={C.textMuted} fontSize={10} fontFamily={F.mono}>
          {fmtMultiple(max)}
        </text>
        <text x={pad.left - 8} y={toY(min) + 4} textAnchor="end" fill={C.textMuted} fontSize={10} fontFamily={F.mono}>
          {fmtMultiple(min)}
        </text>
        <text x={pad.left} y={height - 5} fill={C.textMuted} fontSize={10} fontFamily={F.mono}>
          {fmtDate(bothPoints[0]?.date || points[0].date)}
        </text>
        <text x={pad.left + chartW} y={height - 5} textAnchor="end" fill={C.textMuted} fontSize={10} fontFamily={F.mono}>
          {fmtDate(bothPoints[bothPoints.length - 1]?.date || points[points.length - 1].date)}
        </text>
      </svg>
    </div>
  );
}

function ScenarioCard({ scenario }: { scenario: ValuationScenario }) {
  const meta = SCENARIO_COLORS[scenario.key];
  const isEstimated = scenario.estimated || scenario.method === 'current_multiple_sensitivity';
  return (
    <div style={{
      background: C.bgElevated,
      border: `1px solid ${scenario.key === 'base' ? meta.border : C.border}`,
      borderRadius: R.lg,
      padding: S.md,
      display: 'flex',
      flexDirection: 'column',
      gap: S.sm,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: S.sm, alignItems: 'center' }}>
        <span style={{ color: meta.color, fontSize: F.sizeSm, fontWeight: 700, letterSpacing: '0.04em' }}>
          {scenario.label}
        </span>
        {isEstimated && (
          <span style={badgeStyle(C.warning, C.warningBg, C.warningBorder)}>
            ESTIMADO
          </span>
        )}
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: S.sm, fontSize: F.sizeXs, color: C.textMuted }}>
        <span>P/E aplicado</span>
        <span style={{ color: C.textPrimary, fontFamily: F.mono }}>{fmtMultiple(scenario.multiple)}</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: S.sm, fontSize: F.sizeXs, color: C.textMuted }}>
        <span>Valor estimado</span>
        <span style={{ color: C.textPrimary, fontFamily: F.mono, fontWeight: 700 }}>{fmtMoney(scenario.fairValue)}</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: S.sm, fontSize: F.sizeXs, color: C.textMuted }}>
        <span>Upside</span>
        <span style={{ color: scenario.upsidePct == null ? C.textMuted : scenario.upsidePct >= 0 ? C.positive : C.negative, fontFamily: F.mono }}>
          {fmtPct(scenario.upsidePct)}
        </span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: S.sm, fontSize: F.sizeXs, color: C.textMuted }}>
        <span>Margen de seguridad</span>
        <span style={{ color: scenario.marginOfSafetyPct == null ? C.textMuted : scenario.marginOfSafetyPct >= 0 ? C.positive : C.negative, fontFamily: F.mono }}>
          {fmtPct(scenario.marginOfSafetyPct)}
        </span>
      </div>
      <div style={{ fontSize: F.sizeXs, color: C.textMuted, lineHeight: 1.45 }}>{scenario.basis}</div>
    </div>
  );
}

function PeStatsCard({ stats }: { stats: PeStats }) {
  const title = stats.window === '5y' ? 'P/E histórico 5 años' : 'P/E histórico 10 años';
  return (
    <div style={{
      background: C.bgElevated,
      border: `1px solid ${stats.available ? C.border : C.warningBorder}`,
      borderRadius: R.lg,
      padding: S.md,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: S.sm, marginBottom: S.xs }}>
        <span style={{ fontSize: F.sizeSm, fontWeight: 700, color: C.textPrimary }}>{title}</span>
        <span style={badgeStyle(
          stats.available ? C.info : C.warning,
          stats.available ? C.infoBg : C.warningBg,
          stats.available ? C.infoBorder : C.warningBorder
        )}>
          {stats.available ? `${stats.observations} obs.` : 'N/A'}
        </span>
      </div>
      {stats.available ? (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: S.xs, fontSize: F.sizeXs }}>
            <StatRow label="Mediana" value={fmtMultiple(stats.median)} />
            <StatRow label="Promedio" value={fmtMultiple(stats.average)} />
            <StatRow label="P25" value={fmtMultiple(stats.p25)} />
            <StatRow label="P75" value={fmtMultiple(stats.p75)} />
            <StatRow label="Mín." value={fmtMultiple(stats.min)} />
            <StatRow label="Máx." value={fmtMultiple(stats.max)} />
          </div>
          <div style={{ marginTop: S.xs, fontSize: F.sizeXs, color: C.textMuted }}>
            Cobertura {stats.coverageYears.toFixed(1)} años{stats.complete ? '' : ' (parcial)'}.
          </div>
          {stats.warning && (
            <div style={{ marginTop: S.xs, fontSize: F.sizeXs, color: C.warning, lineHeight: 1.45 }}>{stats.warning}</div>
          )}
        </>
      ) : (
        <div style={{ fontSize: F.sizeXs, color: C.warning, lineHeight: 1.45 }}>
          {stats.warning || 'No hay observaciones suficientes; no se extrapola el P/E.'}
        </div>
      )}
    </div>
  );
}

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: S.xs }}>
      <span style={{ color: C.textMuted }}>{label}</span>
      <span style={{ color: C.textPrimary, fontFamily: F.mono }}>{value}</span>
    </div>
  );
}

function GrowthCard({
  label,
  value,
  sub,
}: {
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div style={{
      border: `1px solid ${C.border}`,
      borderRadius: R.md,
      padding: `${S.xs} ${S.sm}`,
      minWidth: 120,
      flex: '1 1 120px',
      background: C.bgCard,
    }}>
      <div style={{ fontSize: F.sizeXs, color: C.textMuted }}>{label}</div>
      <div style={{ fontSize: F.sizeMd, fontWeight: 700, color: C.textPrimary, fontFamily: F.mono, marginTop: 2 }}>
        {value}
      </div>
      {sub && <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

function QualityCard({ data }: { data: ApiResponse }) {
  const quality = data.quality;
  const color = quality.level === 'high' ? C.positive : quality.level === 'medium' ? C.warning : C.negative;
  return (
    <div style={{
      background: C.bgElevated,
      border: `1px solid ${C.border}`,
      borderRadius: R.lg,
      padding: S.md,
    }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: S.md, alignItems: 'center', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: F.sizeSm, fontWeight: 700, color: C.textPrimary }}>Calidad de datos / confianza</div>
          <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginTop: 2 }}>
            {data.meta.source} · actualizado {fmtUpdated(data.updatedAt)} · {data.meta.currency || 'moneda N/A'}
          </div>
        </div>
        <span style={badgeStyle(color, quality.level === 'high' ? C.positiveBg : quality.level === 'medium' ? C.warningBg : C.negativeBg, quality.level === 'high' ? C.positiveBorder : quality.level === 'medium' ? C.warningBorder : C.negativeBorder)}>
          {quality.score}/100 · {quality.level.toUpperCase()}
        </span>
      </div>
      <div style={{
        height: 6,
        borderRadius: R.full,
        background: C.bgCard,
        overflow: 'hidden',
        marginTop: S.sm,
      }}>
        <div style={{ width: `${quality.score}%`, height: '100%', background: color, borderRadius: R.full }} />
      </div>
      <div style={{ display: 'grid', gap: 5, marginTop: S.sm }}>
        {quality.checks.map((check) => <QualityRow key={check.id} check={check} />)}
      </div>
    </div>
  );
}

function QualityRow({ check }: { check: DataQualityCheck }) {
  const meta = STATUS_META[check.status];
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '8px 1fr', gap: S.sm, alignItems: 'start', fontSize: F.sizeXs }}>
      <span style={{ width: 7, height: 7, borderRadius: R.full, background: meta.color, marginTop: 4 }} />
      <div>
        <span style={{ color: C.textSecondary, fontWeight: 600 }}>{check.label}: </span>
        <span style={{ color: C.textMuted }}>{check.detail}</span>
      </div>
    </div>
  );
}

function AnnualTable({ rows }: { rows: AnnualEpsVpsPoint[] }) {
  if (rows.length === 0) {
    return <div style={{ fontSize: F.sizeSm, color: C.textMuted }}>Sin EPS anual disponible.</div>;
  }
  const ordered = [...rows].reverse();
  return (
    <div style={{ overflowX: 'auto', border: `1px solid ${C.border}`, borderRadius: R.lg }}>
      <div style={{
        display: 'grid',
        gridTemplateColumns: '70px 1fr 1fr 1fr 1fr',
        minWidth: 520,
        padding: `${S.xs} ${S.sm}`,
        background: C.bgElevated,
        fontSize: F.sizeXs,
        color: C.textMuted,
        fontWeight: 600,
      }}>
        <span>Año fiscal</span>
        <span style={{ textAlign: 'right' }}>EPS diluido</span>
        <span style={{ textAlign: 'right' }}>EPS básico</span>
        <span style={{ textAlign: 'right' }}>YoY</span>
        <span style={{ textAlign: 'right' }}>VPS</span>
      </div>
      {ordered.map((row) => (
        <div
          key={row.date}
          style={{
            display: 'grid',
            gridTemplateColumns: '70px 1fr 1fr 1fr 1fr',
            minWidth: 520,
            padding: `${S.xs} ${S.sm}`,
            borderTop: `1px solid ${C.divider}`,
            fontSize: F.sizeSm,
            fontFamily: F.mono,
            alignItems: 'center',
          }}
        >
          <span style={{ color: C.textSecondary }}>
            {row.fiscalYear}
            <span style={{ display: 'block', fontSize: F.sizeXs, color: C.textMuted }}>{fmtDate(row.date)}</span>
          </span>
          <span style={{ textAlign: 'right', color: C.textPrimary }}>
            {fmtMoney(row.eps)}
            <span style={{ display: 'block', fontSize: F.sizeXs, color: C.textMuted }}>{row.epsBasis}</span>
          </span>
          <span style={{ textAlign: 'right', color: C.textSecondary }}>{fmtMoney(row.basicEps)}</span>
          <span style={{ textAlign: 'right', color: row.growthPct == null ? C.textMuted : row.growthPct >= 0 ? C.positive : C.negative }}>
            {fmtPct(row.growthPct)}
          </span>
          <span style={{ textAlign: 'right', color: C.textSecondary }}>{fmtMoney(row.vps)}</span>
        </div>
      ))}
    </div>
  );
}

function SectionHelp({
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
          <div style={{ fontSize: F.sizeSm, fontWeight: 700, color: C.textPrimary, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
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
            border: `1px solid ${open ? C.infoBorder : C.borderHover}`,
            background: open ? C.infoBg : C.bgElevated,
            color: C.info,
            cursor: 'pointer',
            fontSize: 10,
            fontWeight: 700,
            fontFamily: F.mono,
            lineHeight: '16px',
            padding: 0,
          }}
          aria-label={`Ayuda: ${title}`}
        >
          ?
        </button>
      </div>
      {open && (
        <div style={{
          marginTop: S.sm,
          background: C.bgElevated,
          border: `1px solid ${C.infoBorder}`,
          borderRadius: R.lg,
          padding: S.md,
          fontSize: F.sizeXs,
          color: C.textMuted,
          lineHeight: 1.7,
        }}>
          {children}
        </div>
      )}
    </div>
  );
}

function SectionTitle({ children, sub }: { children: string; sub?: string }) {
  return (
    <div style={{ marginBottom: S.sm }}>
      <div style={{ fontSize: F.sizeSm, fontWeight: 700, color: C.textPrimary, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
        {children}
      </div>
      {sub && <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginTop: 2 }}>{sub}</div>}
    </div>
  );
}

export default function PriceVsEpsPanel({ symbol }: { symbol: string }) {
  const [data, setData] = useState<ApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<RangeKey>('5Y');
  const [methodologyOpen, setMethodologyOpen] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/price-vs-eps?symbol=${encodeURIComponent(symbol)}`);
      if (!res.ok) {
        setData(null);
        return;
      }
      setData(await res.json());
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [symbol]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  if (loading) {
    return (
      <div style={{
        background: C.bgCard,
        border: `1px solid ${C.border}`,
        borderRadius: R.xl,
        padding: S.xl,
      }}>
        <div style={{
          height: 220,
          borderRadius: R.lg,
          background: `linear-gradient(90deg, ${C.bgElevated} 25%, ${C.bgCardHover} 50%, ${C.bgElevated} 75%)`,
          backgroundSize: '200% 100%',
          animation: 'shimmer 2s linear infinite',
        }} />
      </div>
    );
  }

  if (!data) return null;

  const verdict = data.verdict === 'unavailable' && !data.available
    ? { label: 'SIN DATOS', color: C.textMuted, bg: C.bgElevated, border: C.border }
    : VERDICT_META[data.verdict];
  const gapColor = data.upsidePct == null ? C.textMuted : data.upsidePct >= 0 ? C.positive : C.negative;
  const medianPe = data.peHistory.fiveYear.median ?? data.peHistory.tenYear.median ?? null;
  const growth = data.growth;

  return (
    <div style={{
      background: C.bgCard,
      border: `1px solid ${C.border}`,
      borderRadius: R.xl,
      padding: S.xl,
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: S.md,
        marginBottom: S.md,
        flexWrap: 'wrap',
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: S.sm, flexWrap: 'wrap' }}>
            <span style={{ fontSize: F.sizeLg }}>📈</span>
            <h3 style={{ margin: 0, fontSize: F.sizeBase, fontWeight: 700, color: C.textPrimary }}>
              Valoración fundamental · {data.symbol}
            </h3>
            {data.updatedAt && (
              <span style={{ fontSize: F.sizeXs, color: C.textMuted }}>
                actualizado {fmtUpdated(data.updatedAt)}
              </span>
            )}
          </div>
          <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginTop: 4, maxWidth: 720, lineHeight: 1.45 }}>
            Ingresos trimestrales vs P/E forward, precio vs valor justo por EPS, escenarios Bear/Base/Bull, P/E histórico y margen de seguridad.
          </div>
        </div>
        <span style={badgeStyle(verdict.color, verdict.bg, verdict.border)}>{verdict.label}</span>
      </div>

      <RevenuePeChart symbol={data.symbol} model={data.revenuePe} currency={data.meta.currency} />

      {!data.available ? (
        <div style={{
          background: C.warningBg,
          border: `1px solid ${C.warningBorder}`,
          borderRadius: R.lg,
          padding: S.md,
          color: C.warning,
          fontSize: F.sizeSm,
          lineHeight: 1.5,
        }}>
          {data.reason || 'No hay datos suficientes para calcular la valoración.'}
        </div>
      ) : (
        <>
          <SectionHelp title="Resumen" sub="Las cifras clave del análisis">
            Mira primero <strong style={{ color: C.textSecondary }}>Precio actual</strong>, <strong style={{ color: C.textSecondary }}>Valor justo base</strong>, <strong style={{ color: C.textSecondary }}>Upside</strong> y <strong style={{ color: C.textSecondary }}>Margen de seguridad</strong>. El margen es la distancia entre el precio y el valor estimado: positivo = precio por debajo del estimado; negativo = por encima. El veredicto resume esa distancia, pero no decide si comprar o vender.
          </SectionHelp>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: S.sm, marginBottom: S.md }}>
            <Metric label="Precio actual" value={fmtMoney(data.currentPrice)} />
            <Metric label="EPS TTM" value={fmtMoney(data.epsTtm)} sub={growth.epsBasis === 'mixed' ? 'diluido/básico mixto' : growth.epsBasis} />
            <Metric label="EPS forward" value={fmtMoney(data.epsForward)} sub={data.forwardValuation.reason ? 'sin estimación fiable' : 'estimación del proveedor'} />
            <Metric label="P/E actual" value={fmtMultiple(data.peHistory.currentPe)} sub={fmtMultiple(data.referencePe) + ' referencia'} />
            <Metric label="P/E mediana 5A" value={fmtMultiple(medianPe)} sub={`${data.peHistory.fiveYear.observations} obs.`} />
            <Metric label="Valor justo base" value={fmtMoney(data.fairValue)} sub={`Banda ${fmtMoney(data.fairLow)} – ${fmtMoney(data.fairHigh)}`} />
            <Metric label="Upside potencial" value={fmtPct(data.upsidePct)} sub="vs precio actual" color={gapColor} />
            <Metric label="Margen de seguridad" value={fmtPct(data.marginOfSafetyPct)} sub="vs valor base" color={data.marginOfSafetyPct == null ? C.textMuted : data.marginOfSafetyPct >= 0 ? C.positive : C.negative} />
            <Metric label="PEG" value={fmtMultiple(data.peg.value)} sub={data.peg.growthPct != null ? `${fmtPct(data.peg.growthPct)} crecimiento` : 'N/A'} color={data.peg.available ? C.textPrimary : C.textMuted} />
          </div>

          <SectionHelp title="Escenarios Bear / Base / Bull" sub="Tres precios razonables, no predicciones">
            <strong style={{ color: C.textSecondary }}>Bear</strong> usa un P/E conservador (percentil 25), <strong style={{ color: C.textSecondary }}>Base</strong> el mediano y <strong style={{ color: C.textSecondary }}>Bull</strong> el optimista (percentil 75). No adivinan el precio futuro: muestran un rango. Si el precio actual está por encima del rango, puede estar caro según el historial; si está por debajo, más barato.
          </SectionHelp>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: S.sm,
            marginBottom: S.md,
          }}>
            <ScenarioCard scenario={data.scenarios.bear} />
            <ScenarioCard scenario={data.scenarios.base} />
            <ScenarioCard scenario={data.scenarios.bull} />
          </div>

          <SectionHelp title="Veredicto" sub="Cómo se decide la clasificación">
            <strong style={{ color: C.textSecondary }}>BARATA</strong> = margen de seguridad base positivo suficiente y confianza aceptable. <strong style={{ color: C.textSecondary }}>CARA</strong> = precio por encima del escenario base. <strong style={{ color: C.textSecondary }}>JUSTA</strong> = precio cerca del rango normal. Si la calidad de datos es baja, el sistema prefiere no clasificar.
          </SectionHelp>
          <div style={{
            background: data.verdict === 'undervalued' ? C.positiveBg : data.verdict === 'overvalued' ? C.negativeBg : data.verdict === 'fair' ? C.warningBg : C.bgElevated,
            border: `1px solid ${data.verdict === 'undervalued' ? C.positiveBorder : data.verdict === 'overvalued' ? C.negativeBorder : data.verdict === 'fair' ? C.warningBorder : C.border}`,
            borderRadius: R.lg,
            padding: `${S.sm} ${S.md}`,
            marginBottom: S.md,
            fontSize: F.sizeSm,
            color: C.textSecondary,
            lineHeight: 1.5,
          }}>
            <span style={{ fontWeight: 700, color: verdict.color }}>{verdict.label}: </span>
            {data.classificationExplanation}
          </div>

          <SectionHelp title="Gráfico precio vs valor justo" sub="Rangos 1A / 3A / 5A / 10A / MAX y tooltips">
            La línea <strong style={{ color: C.textSecondary }}>turquesa</strong> es el precio real. La línea <strong style={{ color: C.textSecondary }}>ámbar punteada</strong> es el valor justo base de cada día. La zona sombreada es el rango Bear–Bull: arriba, el precio se ha pagado caro frente a ese rango; abajo, barato. Pasa el ratón sobre el gráfico para ver fecha, precio, EPS, P/E y diferencia.
          </SectionHelp>
          <div style={{
            background: C.bgBase,
            border: `1px solid ${C.border}`,
            borderRadius: R.lg,
            padding: S.md,
            marginBottom: S.md,
          }}>
            <MainChart series={data.series} range={range} onRange={setRange} referencePe={data.referencePe} />
            <PeHistoryChart series={data.series} range={range} medianPe={medianPe} currentPe={data.peHistory.currentPe} />
          </div>

          <SectionHelp title="P/E histórico" sub="Qué multiple ha pagado el mercado por la acción">
            P/E = precio ÷ EPS. La mediana 5A es el “multiple normal” de los últimos 5 años disponibles. Bear usa el percentil 25 y Bull el percentil 75. Si ves <strong style={{ color: C.textSecondary }}>N/A</strong> en 10A, Yahoo no entrega suficientes años fiscales: no se inventa ni extrapola.
          </SectionHelp>
          <div style={{ display: 'grid', gap: S.md, marginBottom: S.md }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: S.sm }}>
              <PeStatsCard stats={data.peHistory.fiveYear} />
              <PeStatsCard stats={data.peHistory.tenYear} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: S.md, marginBottom: S.md }}>
            <div style={{ background: C.bgElevated, border: `1px solid ${C.border}`, borderRadius: R.lg, padding: S.md }}>
              <SectionHelp title="Crecimiento del EPS" sub="Reportado vs TTM vs forward; no son intercambiables">
                <strong style={{ color: C.textSecondary }}>YoY</strong> compara el último cierre fiscal con el anterior. <strong style={{ color: C.textSecondary }}>CAGR 3A/5A</strong> es el crecimiento anual compuesto si hay suficientes años. <strong style={{ color: C.textSecondary }}>TTM</strong> son los últimos 12 meses; <strong style={{ color: C.textSecondary }}>Forward</strong> es una estimación futura. Usa TTM para el presente y forward como escenario, nunca como dato confirmado.
              </SectionHelp>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: S.xs }}>
                <GrowthCard label="YoY anual" value={fmtPct(growth.yoyPct)} sub="último cierre fiscal" />
                <GrowthCard label="CAGR 3A" value={fmtPct(growth.cagr3yPct)} sub="EPS anual" />
                <GrowthCard label="CAGR 5A" value={fmtPct(growth.cagr5yPct)} sub="requiere 6 cierres" />
                <GrowthCard label="TTM YoY" value={fmtPct(growth.ttmYoYPct)} sub="trimestral TTM" />
                <GrowthCard label="TTM vs anual" value={fmtPct(growth.ttmVsAnnualPct)} sub="diferencia de métrica" />
                <GrowthCard label="Forward growth" value={fmtPct(growth.forwardGrowthPct)} sub="estimación proveedor" />
              </div>
              {growth.warning && (
                <div style={{ marginTop: S.sm, fontSize: F.sizeXs, color: C.warning, lineHeight: 1.45 }}>
                  {growth.warning}
                </div>
              )}
              <div style={{ marginTop: S.md }}>
                <AnnualTable rows={data.annual} />
              </div>
            </div>

            <div style={{ display: 'grid', gap: S.sm, alignContent: 'start' }}>
              <div style={{ background: C.bgElevated, border: `1px solid ${C.border}`, borderRadius: R.lg, padding: S.md }}>
                <SectionHelp title="Forward valuation" sub="EPS forward × P/E de referencia base">
                  Esta tarjeta proyecta cuánto valdría la acción si el mercado aplicara su P/E histórico base a las ganancias estimadas del próximo año. El <strong style={{ color: C.textSecondary }}>Forward P/E actual</strong> se muestra solo como referencia de mercado; usarlo aquí daría siempre el precio actual y no aportaría información nueva.
                </SectionHelp>
                {data.forwardValuation.available ? (
                  <>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: S.xs, fontSize: F.sizeSm }}>
                      <StatRow label="Forward EPS" value={fmtMoney(data.forwardValuation.eps)} />
                      <StatRow label="Forward P/E actual" value={fmtMultiple(data.forwardValuation.currentForwardPe)} />
                      <StatRow label="Múltiplo aplicado" value={fmtMultiple(data.forwardValuation.multipleUsed)} />
                      <StatRow label="Forward Fair Value" value={fmtMoney(data.forwardValuation.fairValue)} />
                      <StatRow label="Upside" value={fmtPct(data.forwardValuation.upsidePct)} />
                      <StatRow label="Margen de seguridad" value={fmtPct(data.forwardValuation.marginOfSafetyPct)} />
                    </div>
                    <div style={{ marginTop: S.sm, fontSize: F.sizeXs, color: C.textMuted, lineHeight: 1.45 }}>
                      El P/E forward actual se muestra como referencia de mercado. El valor forward aplica el P/E histórico base al EPS forward; usar el P/E forward actual reproduciría el precio de mercado.
                    </div>
                  </>
                ) : (
                  <div style={{ fontSize: F.sizeXs, color: C.warning, lineHeight: 1.45 }}>
                    {data.forwardValuation.reason || 'Forward valuation no disponible.'}
                  </div>
                )}
              </div>

              <div style={{ background: C.bgElevated, border: `1px solid ${C.border}`, borderRadius: R.lg, padding: S.md }}>
                <SectionHelp title="PEG Ratio" sub="P/E actual dividido por crecimiento positivo del EPS">
                  El PEG intenta responder: “¿estoy pagando demasiado por el crecimiento?”. Como regla general, PEG bajo puede ser más atractivo, pero depende de que el crecimiento sea real y sostenible. Si el crecimiento es negativo o no hay dato, se marca N/A para no dar una lectura engañosa.
                </SectionHelp>
                {data.peg.available ? (
                  <>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: S.sm }}>
                      <span style={{ fontSize: F.sizeXl, fontWeight: 700, color: C.textPrimary, fontFamily: F.mono }}>
                        {fmtMultiple(data.peg.value, 2)}
                      </span>
                      <span style={{ fontSize: F.sizeXs, color: C.textMuted }}>
                        crecimiento {fmtPct(data.peg.growthPct)} ({data.peg.growthSource === 'annual_yoy' ? 'YoY anual' : 'forward'})
                      </span>
                    </div>
                    <div style={{ marginTop: S.xs, fontSize: F.sizeXs, color: C.textMuted, lineHeight: 1.45 }}>
                      {data.peg.interpretation}
                    </div>
                  </>
                ) : (
                  <div style={{ fontSize: F.sizeXs, color: C.warning, lineHeight: 1.45 }}>{data.peg.reason}</div>
                )}
              </div>
            </div>
          </div>

          <SectionHelp title="Calidad de datos / confianza" sub="Qué tan fiables son estos números">
            Cada check suma o resta confianza. Si hay pocos años de historia, falta EPS forward, hay monedas distintas o el desfase de reporte es incierto, la calidad baja. Con baja calidad, el veredicto puede desactivarse: es mejor decir “sin clasificación” que dar una señal falsa.
          </SectionHelp>
          <div style={{ marginBottom: S.md }}>
            <QualityCard data={data} />
          </div>

          {data.meta.warnings.length > 0 && (
            <div style={{
              background: C.warningBg,
              border: `1px solid ${C.warningBorder}`,
              borderRadius: R.lg,
              padding: `${S.sm} ${S.md}`,
              marginBottom: S.md,
              fontSize: F.sizeXs,
              color: C.warning,
              lineHeight: 1.55,
            }}>
              <div style={{ fontWeight: 700, marginBottom: 2 }}>Advertencias de datos</div>
              {data.meta.warnings.map((warning, index) => (
                <div key={`warning-${index}`}>· {warning}</div>
              ))}
            </div>
          )}
        </>
      )}

      <button
        type="button"
        onClick={() => setMethodologyOpen((open) => !open)}
        style={{
          width: '100%',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          background: C.bgElevated,
          border: `1px solid ${C.border}`,
          borderRadius: R.md,
          padding: `${S.sm} ${S.md}`,
          color: C.textSecondary,
          cursor: 'pointer',
          fontSize: F.sizeSm,
          fontWeight: 600,
          fontFamily: F.family,
          textAlign: 'left',
        }}
      >
        <span>Valuation Methodology</span>
        <span style={{ color: C.textMuted, fontFamily: F.mono }}>{methodologyOpen ? '−' : '+'}</span>
      </button>

      {methodologyOpen && (
        <div style={{
          border: `1px solid ${C.border}`,
          borderTop: 'none',
          borderRadius: `0 0 ${R.md} ${R.md}`,
          padding: S.md,
          background: C.bgBase,
          fontSize: F.sizeXs,
          color: C.textMuted,
          lineHeight: 1.65,
        }}>
          <div><strong style={{ color: C.textSecondary }}>Escenarios.</strong> Base = EPS TTM × mediana del P/E histórico. Bear = percentil 25 y Bull = percentil 75 cuando hay observaciones suficientes. Si no hay histórico, se usa una sensibilidad 80% / 100% / 120% sobre el P/E actual y se marca como estimación.</div>
          <div><strong style={{ color: C.textSecondary }}>P/E histórico.</strong> Se calcula como precio de cierre / EPS fiscal vigente en esa fecha, aplicando un desfase conservador de {data.meta.reportingLagDays} días desde el cierre fiscal. Los precios son close ajustado por splits. No se aplica el P/E actual retrospectivamente.</div>
          <div><strong style={{ color: C.textSecondary }}>EPS.</strong> Se distingue EPS fiscal anual, TTM y forward. Se prioriza EPS diluido; si se mezcla con básico se advierte. TTM y cierre fiscal no son equivalentes.</div>
          <div><strong style={{ color: C.textSecondary }}>Forward.</strong> El valor forward aplica el múltiplo base histórico al EPS forward. El P/E forward actual (precio / EPS forward) se muestra solo como referencia; usarlo para valorar reproduciría el precio actual.</div>
          <div><strong style={{ color: C.textSecondary }}>PEG.</strong> PEG = P/E actual / crecimiento positivo del EPS (YoY anual o, si falta, crecimiento forward). Crecimiento ≤ 0 o no disponible ⇒ N/A. PEG &lt; 1 no clasifica automáticamente una acción como barata.</div>
          <div><strong style={{ color: C.textSecondary }}>Upside vs margen de seguridad.</strong> Upside = (Fair Value − precio) / precio. Margen de seguridad = (Fair Value − precio) / Fair Value. Son porcentajes distintos y no se deben confundir.</div>
          <div><strong style={{ color: C.textSecondary }}>Clasificación.</strong> UNDERVALUED requiere margen de seguridad base ≥ {data.meta.criteria.undervaluedMosPct}% y confianza suficiente; OVERVALUED requiere margen ≤ {data.meta.criteria.overvaluedMosPct}%. Si la calidad es baja, no se emite clasificación fuerte.</div>
          <div><strong style={{ color: C.textSecondary }}>Histórico 10 años.</strong> Yahoo Finance suele limitar los estados financieros a unos 5 años. Si no hay cobertura de 10 años, se muestra N/A y no se extrapola.</div>
        </div>
      )}

      <div style={{ marginTop: S.md, fontSize: F.sizeXs, color: C.textMuted, lineHeight: 1.5 }}>
        <div>
          {data.meta.source} · precio {data.meta.priceBasis} · datos actualizados {fmtUpdated(data.updatedAt)}.
        </div>
        <div style={{ marginTop: 4 }}>
          Valuation estimates are based on historical and/or projected financial metrics. They are analytical estimates, not price targets or investment recommendations.
        </div>
      </div>
    </div>
  );
}
