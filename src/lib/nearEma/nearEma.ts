/**
 * "Cerca de EMAs" — motor puro.
 *
 * Dado el histórico diario de un símbolo, calcula la EMA de 8/21/50/200 y la
 * distancia del precio a cada una. La UI usa estos datos para filtrar acciones
 * que están cerca (por encima o por debajo) o que acaban de cruzar una EMA.
 *
 * Reglas:
 * - `distPct` = (precio − EMA) / EMA · 100. Positivo = precio por encima.
 * - Cruce hoy = el lado del cierre respecto a la EMA cambió entre la vela
 *   anterior y la última (arriba o abajo). Una vela exactamente en la EMA no
 *   cuenta como cruce.
 * - `crossedSessionsAgo` = número de sesiones desde el último cruce dentro de
 *   `crossLookback` (0 = hoy, 1 = ayer...). `null` si no hubo cruce reciente.
 * - `slopePct` = cambio porcentual de la EMA en las últimas `slopeLookback`
 *   sesiones. Sirve para saber si la media sube o baja.
 *
 * Todo es puro: sin red, sin estado y sin dependencias de UI.
 */

export type EmaPeriod = 8 | 21 | 50 | 200;

export const EMA_PERIODS: EmaPeriod[] = [8, 21, 50, 200];

export type EmaSide = 'above' | 'below' | 'at' | 'na';
export type CrossDirection = 'up' | 'down';

export type NearEmaSignal =
  | 'cross_up'
  | 'cross_down'
  | 'near_above'
  | 'near_below'
  | 'above'
  | 'below'
  | 'na';

export type EmaStack = 'up' | 'down' | 'mixed' | 'na';

export interface NearEmaBar {
  date?: string;
  close: number | null | undefined;
}

export interface NearEmaConfig {
  periods?: EmaPeriod[];
  /** Distancia absoluta (en %) por debajo de la cual se considera "cerca". */
  thresholdPct?: number;
  /** Sesiones hacia atrás para buscar el último cruce. */
  crossLookback?: number;
  /** Sesiones hacia atrás para medir la pendiente de la EMA. */
  slopeLookback?: number;
}

export interface EmaMetric {
  period: EmaPeriod;
  value: number | null;
  distPct: number | null;
  side: EmaSide;
  near: boolean;
  crossToday: CrossDirection | null;
  crossedSessionsAgo: number | null;
  slopePct: number | null;
}

export interface NearEmaRow {
  symbol: string;
  price: number;
  prevClose: number | null;
  changePct: number | null;
  asOf: string | null;
  bars: number;
  emas: EmaMetric[];
  nearest: { period: EmaPeriod; distPct: number } | null;
  stack: EmaStack;
  quality: 'full' | 'partial';
  tags: string[];
}

export const DEFAULT_NEAR_EMA_CONFIG: Required<NearEmaConfig> = {
  periods: EMA_PERIODS,
  thresholdPct: 1.5,
  crossLookback: 3,
  slopeLookback: 5,
};

/**
 * Serie de EMA clásica. Las posiciones anteriores a `period - 1` son `null`;
 * la primera EMA es la SMA de las primeras `period` velas (semilla estándar).
 */
export function emaSeries(closes: number[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(closes.length).fill(null);
  if (!Number.isFinite(period) || period < 1 || closes.length < period) return out;

  const k = 2 / (period + 1);
  let seed = 0;
  for (let i = 0; i < period; i++) {
    if (!Number.isFinite(closes[i])) return out;
    seed += closes[i];
  }
  let prev = seed / period;
  out[period - 1] = prev;
  for (let i = period; i < closes.length; i++) {
    if (!Number.isFinite(closes[i])) return out;
    prev = closes[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

function sideOf(close: number, ema: number | null): EmaSide {
  if (ema == null || !Number.isFinite(ema) || ema <= 0) return 'na';
  const diff = close - ema;
  // Tolerancia relativa 1e-9: el cierre "en" la EMA no define lado.
  if (Math.abs(diff) <= ema * 1e-9) return 'at';
  return diff > 0 ? 'above' : 'below';
}

function metricFor(
  closes: number[],
  series: (number | null)[],
  period: EmaPeriod,
  config: Required<NearEmaConfig>,
): EmaMetric {
  const n = closes.length;
  const value = n > 0 ? series[n - 1] : null;
  const price = n > 0 ? closes[n - 1] : null;

  let distPct: number | null = null;
  let side: EmaSide = 'na';
  if (value != null && value > 0 && price != null) {
    distPct = ((price - value) / value) * 100;
    side = sideOf(price, value);
  }

  let crossToday: CrossDirection | null = null;
  let crossedSessionsAgo: number | null = null;

  const firstIndex = Math.max(1, n - 1 - Math.max(0, config.crossLookback));
  for (let i = n - 1; i >= firstIndex; i--) {
    const emaNow = series[i];
    const emaPrev = series[i - 1];
    if (emaNow == null || emaPrev == null) break;
    const now = sideOf(closes[i], emaNow);
    const prev = sideOf(closes[i - 1], emaPrev);
    if ((prev === 'below' && now === 'above') || (prev === 'above' && now === 'below')) {
      crossedSessionsAgo = n - 1 - i;
      if (i === n - 1) crossToday = now === 'above' ? 'up' : 'down';
      break;
    }
  }

  let slopePct: number | null = null;
  const slopeIdx = n - 1 - Math.max(0, config.slopeLookback);
  if (value != null && value > 0 && slopeIdx >= 0) {
    const past = series[slopeIdx];
    if (past != null && past > 0) slopePct = ((value - past) / past) * 100;
  }

  return {
    period,
    value,
    distPct,
    side,
    near: distPct != null && Math.abs(distPct) <= config.thresholdPct,
    crossToday,
    crossedSessionsAgo,
    slopePct,
  };
}

/**
 * Alineación de las medias: `up` si EMA8 > EMA21 > EMA50 > EMA200 (o las tres
 * primeras si la EMA200 aún no está lista), `down` si el orden es inverso.
 */
export function emaStack(values: Partial<Record<EmaPeriod, number | null>>): EmaStack {
  const e8 = values[8] ?? null;
  const e21 = values[21] ?? null;
  const e50 = values[50] ?? null;
  const e200 = values[200] ?? null;
  if (e8 == null || e21 == null || e50 == null) return 'na';
  const shortUp = e8 > e21 && e21 > e50;
  const shortDown = e8 < e21 && e21 < e50;
  if (e200 != null) {
    if (shortUp && e50 > e200) return 'up';
    if (shortDown && e50 < e200) return 'down';
  } else if (shortUp) {
    return 'up';
  } else if (shortDown) {
    return 'down';
  }
  return 'mixed';
}

/** Métrica con menor distancia absoluta (la EMA "más cercana"). */
export function nearestMetric(metrics: EmaMetric[]): EmaMetric | null {
  let best: EmaMetric | null = null;
  for (const m of metrics) {
    if (m.distPct == null) continue;
    if (best == null || Math.abs(m.distPct) < Math.abs(best.distPct as number)) best = m;
  }
  return best;
}

/**
 * Clasifica la señal de una EMA para un umbral de "cerca" dado. El cruce tiene
 * prioridad sobre la proximidad.
 */
export function classifyEma(metric: EmaMetric | null, thresholdPct = 1.5): NearEmaSignal {
  if (!metric || metric.distPct == null) return 'na';
  if (metric.crossToday === 'up') return 'cross_up';
  if (metric.crossToday === 'down') return 'cross_down';
  const near = Math.abs(metric.distPct) <= thresholdPct;
  const above = (metric.distPct ?? 0) >= 0;
  if (near) return above ? 'near_above' : 'near_below';
  return above ? 'above' : 'below';
}

/**
 * Construye la fila de un símbolo. Devuelve `null` si no hay al menos dos
 * cierres válidos (sin precio y sin cambio no hay nada que mostrar).
 */
export function buildNearEmaRow(
  symbol: string,
  rawBars: NearEmaBar[] | null | undefined,
  config: NearEmaConfig = {},
): NearEmaRow | null {
  const cfg: Required<NearEmaConfig> = {
    periods: config.periods ?? DEFAULT_NEAR_EMA_CONFIG.periods,
    thresholdPct: config.thresholdPct ?? DEFAULT_NEAR_EMA_CONFIG.thresholdPct,
    crossLookback: config.crossLookback ?? DEFAULT_NEAR_EMA_CONFIG.crossLookback,
    slopeLookback: config.slopeLookback ?? DEFAULT_NEAR_EMA_CONFIG.slopeLookback,
  };

  const cleaned: { date?: string; close: number }[] = [];
  for (const b of rawBars ?? []) {
    if (!b || b.close == null || !Number.isFinite(b.close) || b.close <= 0) continue;
    cleaned.push({ date: typeof b.date === 'string' ? b.date : undefined, close: b.close });
  }
  if (cleaned.length < 2) return null;

  if (cleaned.every((b) => b.date)) {
    cleaned.sort((a, b) => (a.date! < b.date! ? -1 : a.date! > b.date! ? 1 : 0));
    const deduped: { date?: string; close: number }[] = [];
    const seen = new Set<string>();
    for (let i = cleaned.length - 1; i >= 0; i--) {
      const d = cleaned[i].date!;
      if (seen.has(d)) continue;
      seen.add(d);
      deduped.push(cleaned[i]);
    }
    deduped.reverse();
    cleaned.length = 0;
    cleaned.push(...deduped);
  }

  const closes = cleaned.map((b) => b.close);
  const n = closes.length;
  const price = closes[n - 1];
  const prevClose = n >= 2 ? closes[n - 2] : null;
  const changePct = prevClose != null && prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : null;

  const metrics: EmaMetric[] = cfg.periods.map((period) =>
    metricFor(closes, emaSeries(closes, period), period, cfg),
  );

  const valueByPeriod: Partial<Record<EmaPeriod, number | null>> = {};
  for (const m of metrics) valueByPeriod[m.period] = m.value;

  const nearest = nearestMetric(metrics);

  const tags: string[] = [];
  for (const m of metrics) {
    if (m.near) tags.push(`near-${m.period}`);
    if (m.crossToday) tags.push(`cross-${m.period}-${m.crossToday}`);
    else if (m.crossedSessionsAgo != null) tags.push(`cross${m.crossedSessionsAgo}-${m.period}`);
  }
  const stack = emaStack(valueByPeriod);
  if (stack !== 'na' && stack !== 'mixed') tags.push(`stack-${stack}`);
  const e200 = valueByPeriod[200];
  if (e200 != null && e200 > 0) tags.push(price >= e200 ? 'above-200' : 'below-200');

  return {
    symbol,
    price,
    prevClose,
    changePct,
    asOf: cleaned[n - 1].date ?? null,
    bars: n,
    emas: metrics,
    nearest: nearest && nearest.distPct != null ? { period: nearest.period, distPct: nearest.distPct } : null,
    stack,
    quality: e200 != null ? 'full' : 'partial',
    tags,
  };
}
