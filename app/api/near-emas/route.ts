// "Cerca de EMAs" — screener de proximidad/cruce del precio respecto a las
// medias exponenciales de 8/21/50/200.
//
// Universo: lista curada de grandes líquidas de EE. UU. (S&P 500 + Nasdaq).
// Datos: barras diarias de Yahoo (~500 días naturales para calentar la EMA200).
// La respuesta trae todas las filas; los filtros de "cerca" se aplican en el
// cliente a partir de `distPct`, así que cambiar el umbral no requiere refetch.
// `refresh=1` / `force=1` saltan la caché.

import { NextRequest, NextResponse } from 'next/server';
import { cacheGet, cacheSet } from '@/src/lib/cache';
import { getHistoricalData } from '@/src/services/yahooFinance';
import { mapLimit } from '@/src/lib/options/gammaScreenerService';
import {
  buildNearEmaRow,
  DEFAULT_NEAR_EMA_CONFIG,
  EMA_PERIODS,
  type EmaPeriod,
  type NearEmaRow,
} from '@/src/lib/nearEma/nearEma';
import {
  NEAR_EMA_UNIVERSE,
  normalizeNearEmaSymbols,
  nearEmaUniverse,
} from '@/src/lib/nearEma/universe';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const CACHE_TTL = 300; // 5 min: barras diarias + vela de hoy en curso
const DEFAULT_LIMIT = 120;
const MAX_LIMIT = 200;
const CONCURRENCY = 8;
// ~500 días naturales ≈ 340 sesiones: suficiente para EMA200 con margen.
const HISTORY_DAYS = 500;

interface NearEmaResponse {
  asOf: number;
  universe: { mode: 'liquid' | 'custom'; requested: number; scanned: number; limit: number };
  config: {
    periods: EmaPeriod[];
    thresholdPct: number;
    crossLookback: number;
    slopeLookback: number;
  };
  rows: NearEmaRow[];
  errors: { symbol: string; error: string }[];
  notes: string[];
}

function parseNumber(v: string | null, fallback: number, min: number, max: number): number {
  if (v == null || v.trim() === '') return fallback;
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function resolveUniverse(req: NextRequest): { symbols: string[]; mode: 'liquid' | 'custom' } {
  const custom = req.nextUrl.searchParams.get('symbols');
  if (custom) {
    const list = normalizeNearEmaSymbols(custom.split(','));
    return { symbols: list, mode: 'custom' };
  }
  return { symbols: [...NEAR_EMA_UNIVERSE], mode: 'liquid' };
}

async function build(req: NextRequest): Promise<NearEmaResponse> {
  const limit = Math.floor(
    parseNumber(req.nextUrl.searchParams.get('limit'), DEFAULT_LIMIT, 1, MAX_LIMIT),
  );
  const thresholdPct = parseNumber(
    req.nextUrl.searchParams.get('thresholdPct'),
    DEFAULT_NEAR_EMA_CONFIG.thresholdPct,
    0.1,
    20,
  );

  const { symbols: full, mode } = resolveUniverse(req);
  const symbols = mode === 'custom' ? full.slice(0, limit) : nearEmaUniverse(limit);

  const start = new Date(Date.now() - HISTORY_DAYS * 86_400_000);
  const errors: { symbol: string; error: string }[] = [];

  const results = await mapLimit(symbols, CONCURRENCY, async (sym) => {
    try {
      const bars = await getHistoricalData(sym, start);
      const row = buildNearEmaRow(sym, bars, {
        periods: EMA_PERIODS,
        thresholdPct,
        crossLookback: DEFAULT_NEAR_EMA_CONFIG.crossLookback,
        slopeLookback: DEFAULT_NEAR_EMA_CONFIG.slopeLookback,
      });
      if (!row) {
        errors.push({ symbol: sym, error: 'sin barras suficientes' });
        return null;
      }
      return row;
    } catch (e: any) {
      errors.push({ symbol: sym, error: e?.message || 'error' });
      return null;
    }
  });

  const rows = results.filter((r): r is NearEmaRow => r != null);
  // Las más cercanas primero (distancia absoluta a la EMA más próxima).
  rows.sort((a, b) => {
    const av = a.nearest ? Math.abs(a.nearest.distPct) : Number.POSITIVE_INFINITY;
    const bv = b.nearest ? Math.abs(b.nearest.distPct) : Number.POSITIVE_INFINITY;
    return av - bv;
  });

  const notes: string[] = [
    'Universo: lista curada de grandes líquidas de EE. UU. (S&P 500 + Nasdaq); no es la composición oficial de los índices.',
    'Datos diarios de Yahoo. Durante la sesión la última vela puede ser la de hoy en curso.',
    'Distancia = (precio − EMA) / EMA · 100. Los cruces se detectan comparando el lado del cierre frente a la EMA en la vela previa.',
  ];
  if (mode === 'liquid' && full.length > symbols.length) {
    notes.push(`Se escanearon los primeros ${symbols.length} de ${full.length} símbolos (ordenados por liquidez).`);
  }
  if (errors.length > 0) {
    notes.push(`${errors.length} símbolo(s) sin datos suficientes fueron omitidos.`);
  }

  return {
    asOf: Date.now(),
    universe: { mode, requested: full.length, scanned: symbols.length, limit },
    config: {
      periods: EMA_PERIODS,
      thresholdPct,
      crossLookback: DEFAULT_NEAR_EMA_CONFIG.crossLookback,
      slopeLookback: DEFAULT_NEAR_EMA_CONFIG.slopeLookback,
    },
    rows,
    errors,
    notes,
  };
}

export async function GET(req: NextRequest) {
  const force =
    req.nextUrl.searchParams.get('refresh') === '1' ||
    req.nextUrl.searchParams.get('force') === '1';
  const limit = Math.floor(
    parseNumber(req.nextUrl.searchParams.get('limit'), DEFAULT_LIMIT, 1, MAX_LIMIT),
  );
  const thresholdPct = parseNumber(
    req.nextUrl.searchParams.get('thresholdPct'),
    DEFAULT_NEAR_EMA_CONFIG.thresholdPct,
    0.1,
    20,
  );
  const symbolsParam = req.nextUrl.searchParams.get('symbols') || '';
  const cacheKey = `near-emas:v1:${limit}:${thresholdPct}:${symbolsParam.slice(0, 200)}`;

  try {
    if (!force) {
      const cached = await cacheGet<NearEmaResponse>(cacheKey);
      if (cached) return NextResponse.json({ ...cached, cached: true });
    }
    const data = await build(req);
    await cacheSet(cacheKey, data, CACHE_TTL);
    return NextResponse.json({ ...data, cached: false });
  } catch (err: any) {
    console.error('[near-emas] error:', err);
    return NextResponse.json(
      { error: err?.message || 'near-emas failed' },
      { status: 500 },
    );
  }
}
