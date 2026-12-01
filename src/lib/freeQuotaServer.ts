import { NextRequest } from 'next/server';
import { getToken } from 'next-auth/jwt';
import { Redis } from '@upstash/redis';
import {
  FREE_DAILY_LIMITS,
  freeQuotaDay,
  freeQuotaKey,
  type FreeQuotaBucketKey,
} from './freeLimits';

export interface FreeQuotaBucket {
  used: number;
  limit: number;
  remaining: number;
}

export interface FreeQuotaSnapshot {
  plan: string;
  day: string;
  available: boolean;
  unlimited: boolean;
  buckets: Partial<Record<FreeQuotaBucketKey, FreeQuotaBucket>>;
}

let redis: Redis | null = null;

function getRedis(): Redis | null {
  if (
    process.env.CACHE_DISABLED === '1' ||
    !process.env.UPSTASH_REDIS_REST_URL ||
    !process.env.UPSTASH_REDIS_REST_TOKEN
  ) {
    return null;
  }
  try {
    if (!redis) redis = Redis.fromEnv();
    return redis;
  } catch {
    return null;
  }
}

async function resolveIdentity(req: NextRequest): Promise<{ userId: string; plan: string }> {
  const secret = process.env.NEXTAUTH_SECRET;
  if (secret) {
    for (const secureCookie of [true, false]) {
      try {
        const token = await getToken({ req, secret, secureCookie });
        if (token) {
          return {
            userId: String(token.sub || req.headers.get('x-forwarded-for') || 'anonymous'),
            plan: String((token as any).plan || 'free').toLowerCase(),
          };
        }
      } catch {
        // sin token legible → seguimos como anónimo
      }
    }
  }
  return {
    userId: req.headers.get('x-forwarded-for') || 'anonymous',
    plan: 'free',
  };
}

export async function readFreeQuota(req: NextRequest): Promise<FreeQuotaSnapshot> {
  const { userId, plan } = await resolveIdentity(req);
  const day = freeQuotaDay();
  const buckets: FreeQuotaSnapshot['buckets'] = {};

  const keys = Object.keys(FREE_DAILY_LIMITS) as FreeQuotaBucketKey[];
  for (const key of keys) {
    buckets[key] = { used: 0, limit: FREE_DAILY_LIMITS[key], remaining: FREE_DAILY_LIMITS[key] };
  }

  if (plan !== 'free') {
    return { plan, day, available: true, unlimited: true, buckets };
  }

  const r = getRedis();
  if (!r) {
    return { plan, day, available: false, unlimited: false, buckets };
  }

  try {
    const values = await Promise.all(
      keys.map((key) => r.get<number | string>(freeQuotaKey(userId, day, key)))
    );
    keys.forEach((key, index) => {
      const used = Math.max(0, Number(values[index]) || 0);
      const limit = FREE_DAILY_LIMITS[key];
      buckets[key] = { used, limit, remaining: Math.max(0, limit - used) };
    });
    return { plan, day, available: true, unlimited: false, buckets };
  } catch (err) {
    console.warn('[free-quota] Redis error:', err);
    return { plan, day, available: false, unlimited: false, buckets };
  }
}
