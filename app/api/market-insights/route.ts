// GET /api/market-insights
//
// Market Insight Engine dashboard endpoint. Admin-gated (enterprise). Builds a
// real data snapshot (Yahoo bars + SPY options + Market Pulse), caches the raw
// snapshot for 10 minutes, and runs the pure analysis engine with a seed so a
// client can regenerate wording without refetching provider data.

import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { isAdminSession } from '@/src/lib/admin';
import { cacheGet, cacheSet } from '@/src/lib/cache';
import { buildMarketSnapshot } from '@/src/services/marketInsightService';
import { analyzeMarket } from '@/src/lib/market/insights';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const SNAPSHOT_KEY = 'market-insights:snapshot:v1';
const SNAPSHOT_TTL = 600;

function parseSeed(raw: string | null): number | null {
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) ? Math.floor(n) : null;
}

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!isAdminSession(session?.user?.email ?? null, (session?.user as any)?.plan ?? null)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
  }

  const params = req.nextUrl.searchParams;
  const force = params.get('force') === '1';
  const forcePulse = params.get('forcePulse') === '1';
  const seed = parseSeed(params.get('seed')) ?? Date.now();
  const maxInsightsRaw = Number(params.get('maxInsights'));
  const maxInsights = Number.isFinite(maxInsightsRaw)
    ? Math.max(1, Math.min(10, Math.floor(maxInsightsRaw)))
    : 8;

  let snapshot = force ? null : await cacheGet<any>(SNAPSHOT_KEY);
  let cachedSnapshot = !!snapshot;

  try {
    if (!snapshot) {
      snapshot = await buildMarketSnapshot({ forcePulse: forcePulse || force });
      await cacheSet(SNAPSHOT_KEY, snapshot, SNAPSHOT_TTL);
      cachedSnapshot = false;
    }

    const analysis = analyzeMarket(snapshot, { seed, maxInsights });

    return NextResponse.json({
      ...analysis,
      seed,
      cachedSnapshot,
      pulse: snapshot.pulse,
      snapshotAsOf: snapshot.asOf,
      updatedAt: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[market-insights] error:', err);
    return NextResponse.json(
      {
        error: 'No se pudo construir el análisis de mercado',
        detail: err instanceof Error ? err.message : 'unknown',
      },
      { status: 502 },
    );
  }
}
