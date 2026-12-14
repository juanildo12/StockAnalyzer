import { Redis } from '@upstash/redis';
import {
  FUNNEL_STEPS,
  funnelDay,
  isFunnelEvent,
  lastFunnelDays,
  type FunnelEvent,
  type FunnelSnapshot,
  type FunnelTrendPoint,
} from './funnel';

const TTL_SECONDS = 90 * 24 * 60 * 60;
const MAX_TREND_DAYS = 30;

let redis: Redis | null = null;

function getRedis(): Redis | null {
  if (process.env.CACHE_DISABLED === '1' || !process.env.UPSTASH_REDIS_REST_URL || !process.env.UPSTASH_REDIS_REST_TOKEN) {
    return null;
  }
  try {
    if (!redis) redis = Redis.fromEnv();
    return redis;
  } catch {
    return null;
  }
}

function hllKey(event: FunnelEvent, day: string): string {
  return `analytics:funnel:hll:${event}:${day}`;
}

function countKey(event: FunnelEvent, day: string): string {
  return `analytics:funnel:count:${event}:${day}`;
}

export async function recordFunnelEvent(event: FunnelEvent, identity: string): Promise<boolean> {
  if (!isFunnelEvent(event)) return false;
  const safeIdentity = identity.trim().slice(0, 160);
  if (!safeIdentity) return false;

  const client = getRedis();
  if (!client) return false;

  const today = funnelDay();
  try {
    await Promise.all([
      client.pfadd(hllKey(event, today), safeIdentity),
      client.expire(hllKey(event, today), TTL_SECONDS),
      client.incr(countKey(event, today)),
      client.expire(countKey(event, today), TTL_SECONDS),
    ]);
    return true;
  } catch (error) {
    console.warn('[Analytics] event write failed:', error);
    return false;
  }
}

export async function getFunnelSnapshot(days: number): Promise<FunnelSnapshot> {
  const safeDays = Math.max(1, Math.min(90, Math.round(days)));
  const dayKeys = lastFunnelDays(safeDays);
  const today = funnelDay();

  const client = getRedis();
  if (!client) {
    return {
      available: false,
      days: safeDays,
      trendDays: 0,
      generatedAt: new Date().toISOString(),
      trend: [],
      steps: FUNNEL_STEPS.map((step) => ({
        event: step.event,
        label: step.label,
        hint: step.hint,
        unique: 0,
        today: 0,
        pctOfVisit: 0,
      })),
    };
  }

  const raw = await Promise.all(
    FUNNEL_STEPS.map(async (step) => {
      try {
        const keys = dayKeys.map((day) => hllKey(step.event, day));
        const [unique, todayUnique] = await Promise.all([
          client.pfcount(keys[0], ...keys.slice(1)),
          client.pfcount(hllKey(step.event, today)),
        ]);
        return { step, unique: Number(unique) || 0, today: Number(todayUnique) || 0 };
      } catch (error) {
        console.warn(`[Analytics] funnel read failed for ${step.event}:`, error);
        return { step, unique: 0, today: 0 };
      }
    })
  );

  // Visitas totales (cada carga cuenta, no solo el visitante único).
  // Se guardan con INCR en `analytics:funnel:count:visit:<día>`.
  const visitTotalsByDay = new Map<string, number>();
  let visitTotal = 0;
  try {
    const totals = await Promise.all(dayKeys.map((day) => client.get<number>(countKey('visit', day))));
    dayKeys.forEach((day, index) => {
      const value = Number(totals[index] ?? 0) || 0;
      visitTotalsByDay.set(day, value);
      visitTotal += value;
    });
  } catch (error) {
    console.warn('[Analytics] visit totals read failed:', error);
  }
  const visitTotalToday = visitTotalsByDay.get(today) ?? 0;

  const trendDays = Math.min(safeDays, MAX_TREND_DAYS);
  const trendKeys = lastFunnelDays(trendDays).reverse();
  let trend: FunnelTrendPoint[] = [];
  try {
    const pipeline = client.pipeline();
    for (const day of trendKeys) {
      for (const step of FUNNEL_STEPS) {
        pipeline.pfcount(hllKey(step.event, day));
      }
    }
    const values = await pipeline.exec();
    let index = 0;
    trend = trendKeys.map((day) => {
      const counts = {} as Record<FunnelEvent, number>;
      for (const step of FUNNEL_STEPS) {
        counts[step.event] = Number(values?.[index] ?? 0) || 0;
        index += 1;
      }
      return { day, counts };
    });
  } catch (error) {
    console.warn('[Analytics] trend read failed:', error);
  }
  trend = trend.map((point) => ({
    ...point,
    totals: { visit: visitTotalsByDay.get(point.day) ?? 0 },
  }));

  const visits = raw.find((row) => row.step.event === 'visit')?.unique ?? 0;
  return {
    available: true,
    days: safeDays,
    trendDays,
    generatedAt: new Date().toISOString(),
    trend,
    steps: raw.map(({ step, unique, today: todayUnique }) => ({
      event: step.event,
      label: step.label,
      hint: step.hint,
      unique,
      today: todayUnique,
      ...(step.event === 'visit' ? { total: visitTotal, totalToday: visitTotalToday } : {}),
      pctOfVisit: visits > 0 ? Math.round((unique / visits) * 1000) / 10 : 0,
    })),
  };
}
