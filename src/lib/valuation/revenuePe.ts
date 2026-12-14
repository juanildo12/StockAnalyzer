export type RevenuePeKind = 'actual' | 'estimate' | 'modeled';
export type RevenuePeSource = 'sec' | 'yahoo' | 'mixed' | null;

export interface RevenuePeActualInput {
  date: string;
  revenue: number | null;
  eps: number | null;
  shares?: number | null;
  fiscalYear?: number | null;
  fiscalQuarter?: number | null;
  filed?: string | null;
  epsAdjusted?: boolean;
  source?: 'sec' | 'yahoo' | string | null;
}

export interface RevenuePeEstimateInput {
  period: string;
  endDate: string;
  revenue: number | null;
  eps: number | null;
}

export interface RevenuePeSplitInput {
  date: string;
  numerator: number;
  denominator: number;
}

export interface RevenuePeInput {
  actuals: RevenuePeActualInput[];
  estimates?: RevenuePeEstimateInput[];
  prices: Array<{ date: string; close: number }>;
  currentPrice?: number | null;
  splits?: RevenuePeSplitInput[];
  fiscalYearEnd?: string | null;
  forwardEpsCurrent?: number | null;
  currency?: string | null;
  asOf?: string | null;
  maxQuarters?: number;
}

export interface RevenuePePoint {
  date: string;
  label: string;
  fiscalYear: number | null;
  fiscalQuarter: number | null;
  revenue: number | null;
  eps: number | null;
  kind: RevenuePeKind;
  price: number | null;
  forwardFy: number | null;
  forwardEps: number | null;
  forwardPe: number | null;
}

export interface RevenuePeAnnualEstimate {
  period: string;
  date: string;
  fiscalYear: number | null;
  revenue: number | null;
  eps: number | null;
}

export interface RevenuePeNextEstimate {
  date: string;
  fiscalYear: number | null;
  revenue: number | null;
  eps: number | null;
  growthPct: number | null;
  label: string;
}

export interface RevenuePeModel {
  available: boolean;
  reason: string | null;
  currency: string | null;
  source: RevenuePeSource;
  points: RevenuePePoint[];
  ttmRevenue: number | null;
  latestActual: RevenuePePoint | null;
  latestYoYPct: number | null;
  nextFyEstimate: RevenuePeNextEstimate | null;
  forwardPeNow: number | null;
  forwardEpsNow: number | null;
  annualEstimates: RevenuePeAnnualEstimate[];
  warnings: string[];
  note: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_MAX_QUARTERS = 56;

const MONTHS: Record<string, number> = {
  january: 1,
  february: 2,
  march: 3,
  april: 4,
  may: 5,
  june: 6,
  july: 7,
  august: 8,
  september: 9,
  october: 10,
  november: 11,
  december: 12,
};

function dayMs(iso: string): number {
  return Date.parse(`${iso}T00:00:00Z`);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isPositive(value: unknown): value is number {
  return isFiniteNumber(value) && value > 0;
}

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

function clampDay(year: number, month: number, day: number): string {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${pad(month)}-${pad(Math.min(day, last))}`;
}

function addMonthsClamped(iso: string, months: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  return clampDay(date.getUTCFullYear(), date.getUTCMonth() + 1, day);
}

function fiscalYearEndParts(value: string | null | undefined): { month: number; day: number } | null {
  if (!value) return null;
  const clean = value.trim();
  const numeric = /^(\d{1,2})-(\d{1,2})$/.exec(clean);
  if (numeric) {
    const month = Number(numeric[1]);
    const day = Number(numeric[2]);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) return { month, day };
  }
  const named = MONTHS[clean.toLowerCase()];
  if (named) return { month: named, day: 31 };
  return null;
}

function fiscalInfo(date: string, fiscalYearEnd?: string | null): { fy: number; fq: number } {
  const dateMs = dayMs(date);
  const dateValue = new Date(`${date}T00:00:00Z`);
  const parts = fiscalYearEndParts(fiscalYearEnd);
  if (!parts) {
    return {
      fy: dateValue.getUTCFullYear(),
      fq: Math.floor(dateValue.getUTCMonth() / 3) + 1,
    };
  }

  const year = dateValue.getUTCFullYear();
  let end = clampDay(year, parts.month, parts.day);
  if (dayMs(end) < dateMs - 10 * DAY_MS) end = clampDay(year + 1, parts.month, parts.day);
  const endValue = new Date(`${end}T00:00:00Z`);
  const monthsToEnd =
    (endValue.getUTCFullYear() - dateValue.getUTCFullYear()) * 12 +
    (endValue.getUTCMonth() - dateValue.getUTCMonth());
  const fq = Math.max(1, Math.min(4, 4 - Math.round(monthsToEnd / 3)));
  return { fy: endValue.getUTCFullYear(), fq };
}

function fiscalEndDate(fy: number, fiscalYearEnd?: string | null): string {
  const parts = fiscalYearEndParts(fiscalYearEnd);
  if (!parts) return `${fy}-12-31`;
  return clampDay(fy, parts.month, parts.day);
}

function quarterLabel(fy: number | null, fq: number | null): string {
  if (fy == null || fq == null) return '';
  return `Q${fq} '${String(fy).slice(-2)}`;
}

function splitFactorAfter(date: string, splits: RevenuePeSplitInput[]): number {
  let factor = 1;
  for (const split of splits) {
    const splitDate = typeof split.date === 'string' ? split.date.slice(0, 10) : '';
    if (!splitDate || splitDate <= date) continue;
    const numerator = isPositive(split.numerator) ? split.numerator : 1;
    const denominator = isPositive(split.denominator) ? split.denominator : 1;
    factor *= denominator / numerator;
  }
  return factor;
}

function pctChange(current: number | null, previous: number | null): number | null {
  if (!isPositive(current) || !isPositive(previous)) return null;
  return ((current - previous) / previous) * 100;
}

interface InternalPoint extends RevenuePePoint {
  source: string | null;
}

function normalizeActuals(input: RevenuePeActualInput[], splits: RevenuePeSplitInput[], fiscalYearEnd?: string | null): InternalPoint[] {
  const byDate = new Map<string, InternalPoint>();
  for (const row of input) {
    const date = typeof row.date === 'string' ? row.date.slice(0, 10) : '';
    if (!date || !Number.isFinite(dayMs(date))) continue;
    const revenue = isFiniteNumber(row.revenue) ? row.revenue : null;
    const rawEps = isFiniteNumber(row.eps) ? row.eps : null;
    if (revenue == null && rawEps == null) continue;
    const splitBase = row.source === 'sec' && typeof row.filed === 'string' && row.filed.length >= 10
      ? row.filed.slice(0, 10)
      : date;
    const eps = rawEps == null
      ? null
      : row.epsAdjusted
        ? rawEps
        : rawEps * splitFactorAfter(splitBase, splits);
    const info = row.fiscalYear != null && row.fiscalQuarter != null
      ? { fy: row.fiscalYear, fq: row.fiscalQuarter }
      : fiscalInfo(date, fiscalYearEnd);
    const point: InternalPoint = {
      date,
      label: quarterLabel(info.fy, info.fq),
      fiscalYear: info.fy,
      fiscalQuarter: info.fq,
      revenue,
      eps,
      kind: 'actual',
      price: null,
      forwardFy: null,
      forwardEps: null,
      forwardPe: null,
      source: typeof row.source === 'string' ? row.source : null,
    };
    byDate.set(date, point);
  }
  return Array.from(byDate.values()).sort((a, b) => dayMs(a.date) - dayMs(b.date));
}

function normalizeEstimates(input: RevenuePeEstimateInput[], fiscalYearEnd?: string | null): Array<InternalPoint & { period: string }> {
  const out: Array<InternalPoint & { period: string }> = [];
  const seen = new Set<string>();
  for (const row of input) {
    const period = typeof row.period === 'string' ? row.period.trim() : '';
    const date = typeof row.endDate === 'string' ? row.endDate.slice(0, 10) : '';
    if (!period || !date || !Number.isFinite(dayMs(date))) continue;
    const key = `${period}:${date}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const info = fiscalInfo(date, fiscalYearEnd);
    out.push({
      date,
      label: quarterLabel(info.fy, info.fq),
      fiscalYear: info.fy,
      fiscalQuarter: info.fq,
      revenue: isFiniteNumber(row.revenue) ? row.revenue : null,
      eps: isFiniteNumber(row.eps) ? row.eps : null,
      kind: 'estimate',
      price: null,
      forwardFy: null,
      forwardEps: null,
      forwardPe: null,
      source: 'yahoo-estimate',
      period,
    });
  }
  return out.sort((a, b) => dayMs(a.date) - dayMs(b.date));
}

function closeTo(date: string, points: InternalPoint[], toleranceDays = 12): InternalPoint | null {
  const target = dayMs(date);
  let best: InternalPoint | null = null;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const point of points) {
    const diff = Math.abs(dayMs(point.date) - target);
    if (diff <= toleranceDays * DAY_MS && diff < bestDiff) {
      best = point;
      bestDiff = diff;
    }
  }
  return best;
}

function seasonalityShares(fy: number, points: InternalPoint[], metric: 'revenue' | 'eps'): number[] {
  const candidates = points
    .filter((point) => point.kind === 'actual' && point.fiscalYear != null && point.fiscalYear < fy)
    .reduce((map, point) => {
      const key = point.fiscalYear as number;
      const list = map.get(key) ?? [];
      list.push(point);
      map.set(key, list);
      return map;
    }, new Map<number, InternalPoint[]>());

  const years = Array.from(candidates.keys()).sort((a, b) => b - a);
  for (const year of years) {
    const list = candidates.get(year) ?? [];
    if (list.length < 4) continue;
    const byQuarter = new Map<number, number>();
    for (const point of list) {
      const q = point.fiscalQuarter;
      const value = metric === 'revenue' ? point.revenue : point.eps;
      if (q == null || !isPositive(value)) continue;
      byQuarter.set(q, value);
    }
    if (byQuarter.size !== 4) continue;
    const values = [1, 2, 3, 4].map((q) => byQuarter.get(q) as number);
    const total = values.reduce((sum, value) => sum + value, 0);
    if (total > 0) return values.map((value) => value / total);
  }

  return [0.25, 0.25, 0.25, 0.25];
}

function priceLookup(prices: Array<{ date: string; close: number }>, currentPrice: number | null) {
  const sorted = prices
    .map((row) => ({ date: row.date.slice(0, 10), close: row.close }))
    .filter((row) => row.date && isPositive(row.close))
    .sort((a, b) => dayMs(a.date) - dayMs(b.date));
  const last = sorted[sorted.length - 1] ?? null;

  return (date: string): number | null => {
    const target = dayMs(date);
    if (last && target > dayMs(last.date)) {
      if (isPositive(currentPrice)) return currentPrice;
      return last.close;
    }
    let lo = 0;
    let hi = sorted.length - 1;
    let found: number | null = null;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (dayMs(sorted[mid].date) <= target) {
        found = sorted[mid].close;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    return found;
  };
}

function sourceOf(points: RevenuePePoint[], actuals: InternalPoint[]): RevenuePeSource {
  const sources = new Set(actuals.map((point) => point.source).filter((value): value is string => Boolean(value)));
  if (sources.size === 0) return null;
  if (sources.size === 1) {
    const value = Array.from(sources)[0];
    if (value === 'sec') return 'sec';
    if (value === 'yahoo') return 'yahoo';
    return null;
  }
  return 'mixed';
}

export function buildRevenuePe(input: RevenuePeInput): RevenuePeModel {
  const splits = Array.isArray(input.splits) ? input.splits : [];
  const fiscalYearEnd = input.fiscalYearEnd ?? null;
  const actuals = normalizeActuals(input.actuals, splits, fiscalYearEnd);
  const estimates = normalizeEstimates(input.estimates ?? [], fiscalYearEnd);
  const warnings: string[] = [];

  if (actuals.filter((point) => point.revenue != null).length < 2) {
    return {
      available: false,
      reason: 'No hay suficientes ingresos trimestrales para construir el gráfico.',
      currency: input.currency ?? null,
      source: sourceOf([], actuals),
      points: [],
      ttmRevenue: null,
      latestActual: null,
      latestYoYPct: null,
      nextFyEstimate: null,
      forwardPeNow: null,
      forwardEpsNow: null,
      annualEstimates: [],
      warnings,
      note: 'Sin datos trimestrales suficientes.',
    };
  }

  const lastActual = actuals[actuals.length - 1];
  const asOf = input.asOf ?? lastActual.date;
  const points: InternalPoint[] = actuals.map((point) => ({ ...point }));

  const direct = estimates.filter((point) => point.period === '0q' || point.period === '+1q');
  for (const estimate of direct) {
    if (estimate.date <= lastActual.date) continue;
    if (closeTo(estimate.date, points)) continue;
    points.push({ ...estimate });
  }

  const annualEstimates: RevenuePeAnnualEstimate[] = estimates
    .filter((point) => point.period === '0y' || point.period === '+1y')
    .map((point) => ({
      period: point.period,
      date: point.date,
      fiscalYear: point.fiscalYear,
      revenue: point.revenue,
      eps: point.eps,
    }))
    .sort((a, b) => dayMs(a.date) - dayMs(b.date));

  for (const annual of annualEstimates) {
    const fy = annual.fiscalYear;
    if (fy == null || !annual.date) continue;
    const fyEnd = annual.date;
    const quarterDates = [
      addMonthsClamped(fyEnd, -9),
      addMonthsClamped(fyEnd, -6),
      addMonthsClamped(fyEnd, -3),
      fyEnd,
    ];

    const placeholders: InternalPoint[] = [];
    for (let index = 0; index < quarterDates.length; index += 1) {
      const date = quarterDates[index];
      if (date <= lastActual.date) continue;
      if (closeTo(date, points)) continue;
      const info = fiscalInfo(date, fiscalYearEnd);
      const point: InternalPoint = {
        date,
        label: quarterLabel(info.fy, info.fq),
        fiscalYear: info.fy,
        fiscalQuarter: info.fq,
        revenue: null,
        eps: null,
        kind: 'modeled',
        price: null,
        forwardFy: null,
        forwardEps: null,
        forwardPe: null,
        source: 'modeled',
      };
      points.push(point);
      placeholders.push(point);
    }

    if (!placeholders.length) continue;

    const known = points.filter(
      (point) => point.fiscalYear === fy && point.kind !== 'modeled' && point.date <= fyEnd && point.date >= addMonthsClamped(fyEnd, -12)
    );
    const knownRevenue = known.reduce((sum, point) => sum + (isFiniteNumber(point.revenue) ? point.revenue : 0), 0);
    const knownEps = known.reduce((sum, point) => sum + (isFiniteNumber(point.eps) ? point.eps : 0), 0);

    const remainingRevenue = annual.revenue != null ? annual.revenue - knownRevenue : null;
    const remainingEps = annual.eps != null ? annual.eps - knownEps : null;

    if (remainingRevenue == null && remainingEps == null) {
      for (const point of placeholders) {
        const index = points.indexOf(point);
        if (index >= 0) points.splice(index, 1);
      }
      continue;
    }

    const modeled = placeholders.filter((point) => point.fiscalYear === fy);
    if (!modeled.length) continue;

    const revenueShares = seasonalityShares(fy, points, 'revenue');
    const epsShares = isPositive(remainingEps) ? seasonalityShares(fy, points, 'eps') : revenueShares;

    const shareTotal = modeled.reduce((sum, point) => {
      const q = point.fiscalQuarter ?? 4;
      return sum + (revenueShares[q - 1] ?? 0.25);
    }, 0);

    for (const point of modeled) {
      const q = point.fiscalQuarter ?? 4;
      const share = shareTotal > 0 ? (revenueShares[q - 1] ?? 0.25) / shareTotal : 1 / modeled.length;
      if (remainingRevenue != null && remainingRevenue > 0) {
        point.revenue = remainingRevenue * share;
      }
      if (remainingEps != null && remainingEps > 0) {
        const epsShare = epsShares[q - 1] ?? share;
        point.eps = remainingEps * epsShare;
      }
    }
  }

  points.sort((a, b) => dayMs(a.date) - dayMs(b.date));
  const byDate = new Map<string, InternalPoint>();
  for (const point of points) {
    const existing = byDate.get(point.date);
    if (!existing || rank(point) < rank(existing)) byDate.set(point.date, point);
  }

  const maxQuarters = input.maxQuarters ?? DEFAULT_MAX_QUARTERS;
  const merged = Array.from(byDate.values())
    .sort((a, b) => dayMs(a.date) - dayMs(b.date))
    .slice(-Math.max(8, maxQuarters));

  const priceAt = priceLookup(input.prices, input.currentPrice ?? null);

  const fyEps = new Map<number, number | null>();
  const fyEnds = new Map<number, string>();
  const annualByFy = new Map<number, RevenuePeAnnualEstimate>();
  for (const annual of annualEstimates) {
    if (annual.fiscalYear == null) continue;
    annualByFy.set(annual.fiscalYear, annual);
    fyEnds.set(annual.fiscalYear, annual.date);
  }

  const byFy = new Map<number, InternalPoint[]>();
  for (const point of merged) {
    if (point.fiscalYear == null) continue;
    const list = byFy.get(point.fiscalYear) ?? [];
    list.push(point);
    byFy.set(point.fiscalYear, list);
    const beacon = fiscalEndDate(point.fiscalYear, fiscalYearEnd);
    if (!fyEnds.has(point.fiscalYear) || point.date > (fyEnds.get(point.fiscalYear) as string)) {
      fyEnds.set(point.fiscalYear, point.date > beacon ? point.date : beacon);
    }
  }

  byFy.forEach((list, fy) => {
    const annual = annualByFy.get(fy);
    if (annual?.eps != null) {
      fyEps.set(fy, annual.eps);
      return;
    }
    const quarters = new Map<number, number>();
    for (const point of list) {
      if (point.fiscalQuarter == null || !isFiniteNumber(point.eps)) continue;
      quarters.set(point.fiscalQuarter, point.eps);
    }
    if (quarters.size === 4) {
      fyEps.set(fy, quarters.get(1)! + quarters.get(2)! + quarters.get(3)! + quarters.get(4)!);
    } else {
      fyEps.set(fy, null);
    }
  });

  const fyOrder = Array.from(fyEnds.entries())
    .map(([fy, end]) => ({ fy, end }))
    .sort((a, b) => dayMs(a.end) - dayMs(b.end));

  const resolved: RevenuePePoint[] = merged.map((point) => {
    const price = priceAt(point.date);
    const forward = fyOrder.find((row) => dayMs(row.end) >= dayMs(point.date)) ?? null;
    const forwardFy = forward?.fy ?? null;
    let forwardEps = forwardFy != null ? fyEps.get(forwardFy) ?? null : null;
    if (
      forwardEps == null &&
      point.kind === 'actual' &&
      point.date === lastActual.date &&
      isPositive(input.forwardEpsCurrent)
    ) {
      forwardEps = input.forwardEpsCurrent;
    }
    const forwardPe = isPositive(price) && isPositive(forwardEps) ? price / forwardEps : null;
    return {
      date: point.date,
      label: point.label,
      fiscalYear: point.fiscalYear,
      fiscalQuarter: point.fiscalQuarter,
      revenue: point.revenue,
      eps: point.eps,
      kind: point.kind,
      price,
      forwardFy,
      forwardEps,
      forwardPe,
    };
  });

  const actualRevenuePoints = resolved.filter((point) => point.kind === 'actual' && isFiniteNumber(point.revenue));
  const ttmRevenue = actualRevenuePoints.length >= 4
    ? actualRevenuePoints.slice(-4).reduce((sum, point) => sum + (point.revenue as number), 0)
    : null;
  const latestActual = actualRevenuePoints[actualRevenuePoints.length - 1] ?? null;
  const latestYoYPct = latestActual && actualRevenuePoints.length >= 5
    ? pctChange(latestActual.revenue, actualRevenuePoints[actualRevenuePoints.length - 5].revenue)
    : null;

  const nextAnnual = [...annualEstimates].reverse().find((row) => row.period === '+1y')
    ?? [...annualEstimates].reverse().find((row) => row.period === '0y')
    ?? null;

  let nextFyEstimate: RevenuePeNextEstimate | null = null;
  if (nextAnnual) {
    const priorAnnual = annualEstimates.find(
      (row) => row.fiscalYear != null && nextAnnual.fiscalYear != null && row.fiscalYear === nextAnnual.fiscalYear - 1
    );
    const priorRevenue = priorAnnual?.revenue
      ?? actualRevenuePoints
        .filter((point) => point.fiscalYear != null && nextAnnual.fiscalYear != null && point.fiscalYear === nextAnnual.fiscalYear - 1)
        .reduce((sum, point) => sum + (point.revenue as number), 0);
    nextFyEstimate = {
      date: nextAnnual.date,
      fiscalYear: nextAnnual.fiscalYear,
      revenue: nextAnnual.revenue,
      eps: nextAnnual.eps,
      growthPct: pctChange(nextAnnual.revenue, isPositive(priorRevenue) ? priorRevenue : null),
      label: nextAnnual.fiscalYear != null ? `FY${nextAnnual.fiscalYear}E` : 'Próximo año',
    };
  }

  const asOfPoint = [...resolved].reverse().find((point) => point.date <= asOf && point.forwardPe != null) ?? null;
  let forwardEpsNow = asOfPoint?.forwardEps ?? null;
  let forwardPeNow = asOfPoint?.forwardPe ?? null;
  if (isPositive(input.forwardEpsCurrent) && isPositive(input.currentPrice)) {
    forwardEpsNow = input.forwardEpsCurrent;
    forwardPeNow = (input.currentPrice as number) / (input.forwardEpsCurrent as number);
  }

  if (resolved.some((point) => point.kind === 'modeled')) {
    warnings.push('Algunos trimestres futuros se reparten desde la estimación anual de Yahoo usando la estacionalidad del último año fiscal.');
  }
  if (resolved.some((point) => (point.kind === 'actual' || point.kind === 'estimate') && point.forwardPe == null)) {
    warnings.push('El P/E forward queda vacío cuando no hay EPS positivo del próximo año fiscal.');
  }

  return {
    available: true,
    reason: null,
    currency: input.currency ?? null,
    source: sourceOf(resolved, actuals),
    points: resolved,
    ttmRevenue,
    latestActual,
    latestYoYPct,
    nextFyEstimate,
    forwardPeNow,
    forwardEpsNow,
    annualEstimates,
    warnings,
    note:
      'Barras: ingresos trimestrales reportados (SEC EDGAR; Yahoo como respaldo). Estimaciones: trimestres 0q/+1q de Yahoo; el resto del próximo año fiscal se modela con la estacionalidad del último año. P/E forward = precio / EPS del próximo año fiscal; en el histórico usa EPS realizado, no el consenso que existía en esa fecha.',
  };
}

function rank(point: RevenuePePoint): number {
  if (point.kind === 'actual') return 0;
  if (point.kind === 'estimate') return 1;
  return 2;
}
