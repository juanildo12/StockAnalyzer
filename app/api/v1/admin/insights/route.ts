import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { isAdminSession } from '@/src/lib/admin';
import { getFunnelSnapshot } from '@/src/lib/analytics/server';
import {
  applyGrowthMemory,
  buildAdminInsightPrompt,
  buildAdminMetrics,
  COMPLETED_GROWTH_ACTIONS,
  parseAdminInsights,
  ruleBasedAdminInsights,
  type AdminAccountCounts,
  type AdminInsights,
} from '@/src/lib/analytics/report';
import { cacheGet, cacheSet } from '@/src/lib/cache';
import { prisma } from '@/src/lib/prisma';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const AI_MODEL = process.env.OPENROUTER_ADMIN_MODEL || 'minimax/minimax-m3.1-flash:free';
const AI_FALLBACK_MODELS = [
  'minimax/minimax-m3.1-flash:free',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
];
const CACHE_TTL = 900;

async function getAccountCounts(): Promise<AdminAccountCounts> {
  try {
    const [totalUsers, subscriptions] = await Promise.all([
      prisma.users.count(),
      prisma.subscriptions.groupBy({
        by: ['plan', 'status'],
        _count: { _all: true },
      }),
    ]);
    const count = (predicate: (row: typeof subscriptions[number]) => boolean) =>
      subscriptions.filter(predicate).reduce((sum, row) => sum + (row._count?._all ?? 0), 0);
    const paidActive = count((row) => (row.status === 'active' || row.status === 'lifetime') && row.plan !== 'free');
    const trialActive = count((row) => row.status === 'trial');
    return {
      totalUsers,
      paidActive,
      trialActive,
      free: Math.max(0, totalUsers - paidActive - trialActive),
    };
  } catch (error) {
    console.warn('[Admin Insights] No se pudieron leer las cuentas:', error);
    return { totalUsers: 0, paidActive: 0, trialActive: 0, free: 0 };
  }
}

async function askAi(prompt: string): Promise<{ insights: AdminInsights; model: string } | null> {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) return null;

  const models = Array.from(new Set([AI_MODEL, ...AI_FALLBACK_MODELS]));
  for (const model of models) {
    try {
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
          'HTTP-Referer': 'https://stock-analyzer-new.vercel.app',
          'X-Title': 'StockAnalyzer Admin Insights',
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'system',
              content: 'Eres un analista de crecimiento de producto. Respondes solo con JSON válido, sin markdown ni texto extra.',
            },
            { role: 'user', content: prompt },
          ],
          max_tokens: 1200,
          temperature: 0.35,
        }),
        signal: AbortSignal.timeout(25000),
      });
      if (!res.ok) continue;
      const json: any = await res.json();
      const text = json?.choices?.[0]?.message?.content
        || json?.choices?.[0]?.message?.reasoning
        || '';
      const insights = parseAdminInsights(typeof text === 'string' ? text : JSON.stringify(text), model);
      if (insights) return { insights, model };
    } catch (error) {
      console.warn(`[Admin Insights] Modelo ${model} no disponible:`, error instanceof Error ? error.message : error);
    }
  }
  return null;
}

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!isAdminSession(session?.user?.email ?? null, (session?.user as any)?.plan ?? null)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
  }

  const rawDays = Number(request.nextUrl.searchParams.get('days') || 7);
  const days = Number.isFinite(rawDays) ? rawDays : 7;
  const refresh = request.nextUrl.searchParams.get('refresh') === '1';

  const funnel = await getFunnelSnapshot(days);
  const accounts = await getAccountCounts();
  const metrics = buildAdminMetrics(funnel, accounts);
  const memoryVersion = COMPLETED_GROWTH_ACTIONS.map((action) => action.id).join('+');
  const cacheKey = [
    'admin:insights:v2', memoryVersion, funnel.days, funnel.generatedAt.slice(0, 13),
    metrics.visits, metrics.signups, metrics.activated,
    metrics.returning, metrics.accounts.totalUsers, metrics.accounts.paidActive,
  ].join(':');

  if (!refresh) {
    const cached = await cacheGet<AdminInsights>(cacheKey);
    if (cached) return NextResponse.json({ insights: cached, metrics });
  }

  const ai = await askAi(buildAdminInsightPrompt(metrics));
  const insights = applyGrowthMemory(ai?.insights ?? ruleBasedAdminInsights(metrics));
  await cacheSet(cacheKey, insights, CACHE_TTL);

  return NextResponse.json({ insights, metrics });
}
