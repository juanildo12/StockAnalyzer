'use client';

import { useMemo, useState } from 'react';
import { colors as C, radius as R, font as F, spacing as S } from '@/src/utils/webTheme';
import type { RevenuePeModel, RevenuePePoint } from '@/src/lib/valuation/revenuePe';

type Metric = 'revenue' | 'eps';
type Range = '5A' | '10A' | 'MAX';

const RANGES: Array<{ key: Range; label: string; years: number | null }> = [
  { key: '5A', label: '5A', years: 5 },
  { key: '10A', label: '10A', years: 10 },
  { key: 'MAX', label: 'MAX', years: null },
];

function addYears(iso: string, years: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCFullYear(date.getUTCFullYear() + years);
  return date.toISOString().slice(0, 10);
}

function fmtCompactMoney(value: number | null | undefined, currency?: string | null): string {
  if (value == null || !Number.isFinite(value)) return 'N/A';
  const prefix = !currency || currency === 'USD' ? '$' : `${currency} `;
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1e12) return `${sign}${prefix}${(abs / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `${sign}${prefix}${(abs / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `${sign}${prefix}${(abs / 1e6).toFixed(1)}M`;
  return `${sign}${prefix}${abs.toFixed(2)}`;
}

function fmtMoney(value: number | null | undefined, currency?: string | null): string {
  if (value == null || !Number.isFinite(value)) return 'N/A';
  const prefix = !currency || currency === 'USD' ? '$' : `${currency} `;
  return `${value < 0 ? '-' : ''}${prefix}${Math.abs(value).toFixed(2)}`;
}

function fmtMultiple(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return 'N/A';
  return `${value.toFixed(value >= 100 ? 0 : 1)}x`;
}

function fmtPct(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return 'N/A';
  return `${value >= 0 ? '+' : ''}${value.toFixed(1)}%`;
}

function fmtDate(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  return date.toLocaleDateString('es', { month: 'short', day: 'numeric', year: 'numeric' });
}

function kindLabel(kind: RevenuePePoint['kind']): { label: string; color: string; bg: string; border: string } {
  if (kind === 'actual') return { label: 'REAL', color: C.positive, bg: C.positiveBg, border: C.positiveBorder };
  if (kind === 'estimate') return { label: 'ESTIMACIÓN', color: C.warning, bg: C.warningBg, border: C.warningBorder };
  return { label: 'MODELADO', color: C.textMuted, bg: C.bgElevated, border: C.border };
}

function LegendSwatch({ kind }: { kind: RevenuePePoint['kind'] }) {
  const fill = kind === 'actual'
    ? C.accent
    : kind === 'estimate'
      ? `repeating-linear-gradient(45deg, ${C.accent} 0 1.5px, transparent 1.5px 4px)`
      : `repeating-linear-gradient(45deg, ${C.accentBorder} 0 1px, transparent 1px 5px)`;
  return (
    <span style={{
      width: 12,
      height: 12,
      borderRadius: 2,
      display: 'inline-block',
      background: fill,
      border: `1px solid ${kind === 'actual' ? C.accent : C.accentBorder}`,
    }} />
  );
}

function Chip({ label, value, sub, color }: { label: string; value: string; sub?: string; color?: string }) {
  return (
    <div style={{
      background: C.bgElevated,
      border: `1px solid ${C.border}`,
      borderRadius: R.lg,
      padding: `${S.sm} ${S.md}`,
      minWidth: 132,
      flex: '1 1 132px',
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

function buildPath(points: RevenuePePoint[], toX: (index: number) => number, toY: (value: number) => number): string {
  let path = '';
  let drawing = false;
  points.forEach((point, index) => {
    if (point.forwardPe == null || !Number.isFinite(point.forwardPe)) {
      drawing = false;
      return;
    }
    path += `${drawing ? 'L' : 'M'}${toX(index).toFixed(1)},${toY(point.forwardPe).toFixed(1)} `;
    drawing = true;
  });
  return path.trim();
}

export default function RevenuePeChart({
  symbol,
  model,
  currency,
}: {
  symbol: string;
  model?: RevenuePeModel | null;
  currency?: string | null;
}) {
  const [metric, setMetric] = useState<Metric>('revenue');
  const [range, setRange] = useState<Range>('MAX');
  const [hover, setHover] = useState<number | null>(null);

  const points = useMemo(() => {
    const all = model?.points ?? [];
    const config = RANGES.find((item) => item.key === range);
    if (!config || config.years == null || all.length === 0) return all;
    const cutoff = addYears(all[all.length - 1].date, -config.years);
    return all.filter((point) => point.date >= cutoff);
  }, [model, range]);

  if (!model?.available || points.length < 2) return null;

  const width = 960;
  const height = 340;
  const pad = { top: 42, right: 64, bottom: 40, left: 66 };
  const chartW = width - pad.left - pad.right;
  const chartH = height - pad.top - pad.bottom;

  const barValues = points.map((point) => (metric === 'revenue' ? point.revenue : point.eps));
  const finiteBars = barValues.filter((value): value is number => value != null && Number.isFinite(value));
  let barMax = Math.max(0, ...finiteBars);
  let barMin = Math.min(0, ...finiteBars);
  if (barMax === barMin) barMax = barMin + 1;
  if (barMax > 0) barMax *= 1.14;
  if (barMin < 0) barMin *= 1.14;

  const peValues = points.map((point) => point.forwardPe).filter((value): value is number => value != null && Number.isFinite(value));
  const peMax = peValues.length ? Math.max(...peValues) * 1.15 : 1;
  const peMin = peValues.length ? Math.max(0, Math.min(...peValues) * 0.65) : 0;

  const slot = chartW / points.length;
  const barW = Math.max(2, slot * 0.62);
  const toX = (index: number) => pad.left + slot * index + slot / 2;
  const toYBar = (value: number) => pad.top + chartH - ((value - barMin) / (barMax - barMin)) * chartH;
  const toYPe = (value: number) => pad.top + chartH - ((value - peMin) / Math.max(peMax - peMin, 0.0001)) * chartH;
  const zeroY = toYBar(0);
  const linePath = buildPath(points, toX, toYPe);

  const gridFractions = [0, 0.25, 0.5, 0.75, 1];
  const leftTicks = gridFractions.map((fraction) => barMin + (barMax - barMin) * fraction);
  const rightTicks = gridFractions.map((fraction) => peMin + (peMax - peMin) * fraction);

  const actualPoints = points.filter((point) => point.kind === 'actual' && (metric === 'revenue' ? point.revenue != null : point.eps != null));
  const latestBar = actualPoints[actualPoints.length - 1] ?? null;
  const modelPoints = points.filter((point) => point.kind !== 'actual' && (metric === 'revenue' ? point.revenue != null : point.eps != null));
  const lastEstimate = modelPoints[modelPoints.length - 1] ?? null;

  const hoverPoint = hover != null ? points[hover] : null;
  const hoverColor = hoverPoint ? kindLabel(hoverPoint.kind) : null;
  const sourceLabel = model.source === 'sec'
    ? 'SEC EDGAR'
    : model.source === 'yahoo'
      ? 'Yahoo'
      : model.source === 'mixed'
        ? 'SEC + Yahoo'
        : 'Datos mixtos';

  const handleMove = (event: React.MouseEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width <= 0) return;
    const ratio = (event.clientX - rect.left) / rect.width;
    const index = Math.max(0, Math.min(points.length - 1, Math.floor(ratio * points.length)));
    setHover(index);
  };

  const hoverLeftPct = hover != null ? Math.max(10, Math.min(90, ((toX(hover) / width) * 100))) : 50;

  return (
    <div style={{
      background: C.bgBase,
      border: `1px solid ${C.border}`,
      borderRadius: R.lg,
      padding: S.md,
      marginBottom: S.md,
    }}>
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: S.md,
        flexWrap: 'wrap',
        marginBottom: S.sm,
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: S.sm, flexWrap: 'wrap' }}>
            <h3 style={{ margin: 0, fontSize: F.sizeBase, fontWeight: 700, color: C.textPrimary }}>
              {symbol} · Ingresos trimestrales vs P/E forward
            </h3>
            <span style={{
              fontSize: F.sizeXs,
              color: C.textMuted,
              border: `1px solid ${C.border}`,
              borderRadius: R.full,
              padding: '2px 8px',
              fontFamily: F.mono,
            }}>
              {sourceLabel}
            </span>
          </div>
          <div style={{ fontSize: F.sizeXs, color: C.textMuted, marginTop: 4, lineHeight: 1.45 }}>
            Barras: {metric === 'revenue' ? 'ingresos por trimestre' : 'EPS diluido por trimestre'} (eje izquierdo).
            Línea: P/E forward del próximo año fiscal (eje derecho).
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: S.sm, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 4 }}>
            {(['revenue', 'eps'] as Metric[]).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setMetric(key)}
                style={{
                  padding: '4px 9px',
                  borderRadius: R.full,
                  border: `1px solid ${metric === key ? C.accentBorder : C.border}`,
                  background: metric === key ? C.accentGlow : 'transparent',
                  color: metric === key ? C.accentLight : C.textMuted,
                  cursor: 'pointer',
                  fontSize: F.sizeXs,
                  fontFamily: F.mono,
                }}
              >
                {key === 'revenue' ? 'Ingresos' : 'EPS'}
              </button>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 4 }}>
            {RANGES.map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setRange(item.key)}
                style={{
                  padding: '4px 9px',
                  borderRadius: R.full,
                  border: `1px solid ${range === item.key ? C.accentBorder : C.border}`,
                  background: range === item.key ? C.accentGlow : 'transparent',
                  color: range === item.key ? C.accentLight : C.textMuted,
                  cursor: 'pointer',
                  fontSize: F.sizeXs,
                  fontFamily: F.mono,
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div
        style={{ position: 'relative' }}
        onMouseMove={handleMove}
        onMouseLeave={() => setHover(null)}
      >
        <svg viewBox={`0 0 ${width} ${height}`} style={{ width: '100%', height: 'auto', display: 'block' }} role="img" aria-label={`Ingresos y P/E forward de ${symbol}`}>
          <defs>
            <pattern id="revenueHatch" patternUnits="userSpaceOnUse" width="5" height="5" patternTransform="rotate(45)">
              <rect width="5" height="5" fill={`${C.accent}22`} />
              <line x1="0" y1="0" x2="0" y2="5" stroke={C.accent} strokeWidth="2" opacity="0.55" />
            </pattern>
            <pattern id="revenueHatchModeled" patternUnits="userSpaceOnUse" width="7" height="7" patternTransform="rotate(45)">
              <rect width="7" height="7" fill={`${C.accent}0D`} />
              <line x1="0" y1="0" x2="0" y2="7" stroke={C.accent} strokeWidth="1.5" opacity="0.3" />
            </pattern>
          </defs>

          {gridFractions.map((fraction, index) => {
            const y = pad.top + chartH - fraction * chartH;
            return (
              <line
                key={`grid-${index}`}
                x1={pad.left}
                x2={width - pad.right}
                y1={y}
                y2={y}
                stroke={C.border}
                strokeWidth="1"
                opacity={fraction === 0 ? 0.9 : 0.45}
              />
            );
          })}

          {points.map((point, index) => {
            if (index % 4 !== 0 && index !== points.length - 1) return null;
            const x = toX(index);
            return (
              <line
                key={`v-${point.date}`}
                x1={x}
                x2={x}
                y1={pad.top}
                y2={pad.top + chartH}
                stroke={C.border}
                strokeWidth="1"
                opacity="0.28"
              />
            );
          })}

          {leftTicks.map((value, index) => (
            <text
              key={`left-${index}`}
              x={pad.left - 8}
              y={pad.top + chartH - (index / (leftTicks.length - 1)) * chartH + 4}
              textAnchor="end"
              fill={C.textMuted}
              fontSize="10"
              fontFamily={F.mono}
            >
              {fmtCompactMoney(value, currency)}
            </text>
          ))}

          {rightTicks.map((value, index) => (
            <text
              key={`right-${index}`}
              x={width - pad.right + 8}
              y={pad.top + chartH - (index / (rightTicks.length - 1)) * chartH + 4}
              textAnchor="start"
              fill={C.warning}
              fontSize="10"
              fontFamily={F.mono}
              opacity="0.9"
            >
              {fmtMultiple(value)}
            </text>
          ))}

          {barMin < 0 && (
            <line
              x1={pad.left}
              x2={width - pad.right}
              y1={zeroY}
              y2={zeroY}
              stroke={C.textMuted}
              strokeWidth="1"
              opacity="0.55"
            />
          )}

          {points.map((point, index) => {
            const value = metric === 'revenue' ? point.revenue : point.eps;
            if (value == null || !Number.isFinite(value)) return null;
            const x = toX(index) - barW / 2;
            const y = toYBar(value);
            const top = Math.min(zeroY, y);
            const h = Math.max(1, Math.abs(zeroY - y));
            const fill = point.kind === 'actual'
              ? C.accent
              : point.kind === 'estimate'
                ? 'url(#revenueHatch)'
                : 'url(#revenueHatchModeled)';
            const isHovered = hover === index;
            return (
              <rect
                key={`bar-${point.date}`}
                x={x}
                y={top}
                width={barW}
                height={h}
                fill={fill}
                stroke={isHovered ? C.textPrimary : point.kind === 'actual' ? C.accent : C.accentBorder}
                strokeWidth={isHovered ? 1.5 : 1}
                opacity={point.kind === 'modeled' ? 0.8 : 1}
                rx={1.5}
              />
            );
          })}

          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke={C.warning}
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}

          {points.map((point, index) => {
            if (point.forwardPe == null || !Number.isFinite(point.forwardPe)) return null;
            if (index % 2 !== 0 && hover !== index) return null;
            return (
              <circle
                key={`dot-${point.date}`}
                cx={toX(index)}
                cy={toYPe(point.forwardPe)}
                r={hover === index ? 4 : 2}
                fill={C.warning}
                stroke={C.bgBase}
                strokeWidth="1"
              />
            );
          })}

          {hover != null && (
            <line
              x1={toX(hover)}
              x2={toX(hover)}
              y1={pad.top}
              y2={pad.top + chartH}
              stroke={C.textPrimary}
              strokeWidth="1"
              strokeDasharray="3 3"
              opacity="0.6"
            />
          )}

          {latestBar && (() => {
            const index = points.indexOf(latestBar);
            const value = metric === 'revenue' ? latestBar.revenue : latestBar.eps;
            if (value == null || index < 0) return null;
            return (
              <text
                x={toX(index)}
                y={Math.max(12, toYBar(value) - 6)}
                textAnchor="middle"
                fill={C.accentLight}
                fontSize="10"
                fontFamily={F.mono}
                fontWeight="700"
              >
                {fmtCompactMoney(value, currency)}
              </text>
            );
          })()}

          {lastEstimate && lastEstimate !== latestBar && (() => {
            const index = points.indexOf(lastEstimate);
            const value = metric === 'revenue' ? lastEstimate.revenue : lastEstimate.eps;
            if (value == null || index < 0) return null;
            return (
              <text
                x={toX(index)}
                y={Math.max(12, toYBar(value) - 6)}
                textAnchor={index > points.length - 4 ? 'end' : 'middle'}
                fill={C.warning}
                fontSize="10"
                fontFamily={F.mono}
                fontWeight="700"
              >
                {fmtCompactMoney(value, currency)}
              </text>
            );
          })()}

          {points.map((point, index) => {
            if (index % 4 !== 0 && index !== points.length - 1) return null;
            return (
              <text
                key={`x-${point.date}`}
                x={toX(index)}
                y={height - 12}
                textAnchor={index === 0 ? 'start' : index === points.length - 1 ? 'end' : 'middle'}
                fill={C.textMuted}
                fontSize="10"
                fontFamily={F.mono}
              >
                {point.label}
              </text>
            );
          })}
        </svg>

        {hoverPoint && hoverColor && (
          <div style={{
            position: 'absolute',
            left: `${hoverLeftPct}%`,
            top: 6,
            transform: 'translateX(-50%)',
            background: C.bgCard,
            border: `1px solid ${C.border}`,
            borderRadius: R.md,
            padding: '8px 10px',
            boxShadow: '0 10px 24px rgba(0,0,0,0.35)',
            pointerEvents: 'none',
            minWidth: 178,
            zIndex: 4,
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: S.sm, marginBottom: 4 }}>
              <span style={{ fontSize: F.sizeXs, fontWeight: 700, color: C.textPrimary, fontFamily: F.mono }}>
                {hoverPoint.label || fmtDate(hoverPoint.date)}
              </span>
              <span style={{
                fontSize: 10,
                fontWeight: 700,
                color: hoverColor.color,
                background: hoverColor.bg,
                border: `1px solid ${hoverColor.border}`,
                borderRadius: R.full,
                padding: '1px 6px',
                fontFamily: F.mono,
              }}>
                {hoverColor.label}
              </span>
            </div>
            <div style={{ fontSize: F.sizeXs, color: C.textSecondary, lineHeight: 1.6 }}>
              <div>Ingresos: <strong style={{ color: C.textPrimary }}>{fmtCompactMoney(hoverPoint.revenue, currency)}</strong></div>
              <div>EPS: <strong style={{ color: C.textPrimary }}>{fmtMoney(hoverPoint.eps, currency)}</strong></div>
              <div>P/E forward: <strong style={{ color: C.warning }}>{fmtMultiple(hoverPoint.forwardPe)}</strong></div>
              <div style={{ color: C.textMuted }}>{fmtDate(hoverPoint.date)}</div>
            </div>
          </div>
        )}
      </div>

      <div style={{ display: 'flex', gap: S.md, flexWrap: 'wrap', marginTop: S.xs, marginBottom: S.sm }}>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: F.sizeXs, color: C.textMuted }}>
          <LegendSwatch kind="actual" /> Trimestral real
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: F.sizeXs, color: C.textMuted }}>
          <LegendSwatch kind="estimate" /> Estimación trimestral
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: F.sizeXs, color: C.textMuted }}>
          <LegendSwatch kind="modeled" /> Modelado desde estimación anual
        </span>
        <span style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: F.sizeXs, color: C.textMuted }}>
          <span style={{ width: 16, height: 3, background: C.warning, borderRadius: 2, display: 'inline-block' }} />
          P/E forward (próximo año fiscal)
        </span>
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: S.sm, marginBottom: S.sm }}>
        <Chip
          label="Ingresos TTM"
          value={fmtCompactMoney(model.ttmRevenue, currency)}
          sub={model.latestYoYPct != null ? `${fmtPct(model.latestYoYPct)} vs año previo` : 'últimos 4 trimestres'}
          color={model.latestYoYPct != null && model.latestYoYPct < 0 ? C.negative : C.textPrimary}
        />
        <Chip
          label={model.latestActual?.label ? `Último trimestre · ${model.latestActual.label}` : 'Último trimestre'}
          value={fmtCompactMoney(model.latestActual?.revenue, currency)}
          sub={model.latestActual ? fmtDate(model.latestActual.date) : undefined}
        />
        {model.nextFyEstimate && (
          <Chip
            label={`${model.nextFyEstimate.label} · ingresos`}
            value={fmtCompactMoney(model.nextFyEstimate.revenue, currency)}
            sub={model.nextFyEstimate.growthPct != null ? `${fmtPct(model.nextFyEstimate.growthPct)} vs año previo` : 'estimación de consenso'}
            color={C.warning}
          />
        )}
        <Chip
          label="P/E forward ahora"
          value={fmtMultiple(model.forwardPeNow)}
          sub={model.forwardEpsNow != null ? `EPS forward ${fmtMoney(model.forwardEpsNow, currency)}` : 'sin EPS forward'}
          color={C.warning}
        />
      </div>

      <div style={{ fontSize: F.sizeXs, color: C.textMuted, lineHeight: 1.55 }}>
        {model.note}
        {model.warnings.length > 0 && (
          <div style={{ marginTop: 4 }}>
            {model.warnings.map((warning, index) => (
              <div key={`revpe-warning-${index}`}>· {warning}</div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
