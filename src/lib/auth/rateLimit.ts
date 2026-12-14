import { Redis } from '@upstash/redis';

let redis: Redis | null | undefined;

function getRedis(): Redis | null {
  if (redis !== undefined) return redis;
  if (
    process.env.CACHE_DISABLED === '1' ||
    !process.env.UPSTASH_REDIS_REST_URL ||
    !process.env.UPSTASH_REDIS_REST_TOKEN
  ) {
    redis = null;
    return redis;
  }
  try {
    redis = Redis.fromEnv();
  } catch {
    redis = null;
  }
  return redis;
}

type MemCounter = { count: number; resetAt: number };
const globalStore = globalThis as unknown as { __prospectorAuthRate?: Map<string, MemCounter> };
const mem = (globalStore.__prospectorAuthRate ??= new Map<string, MemCounter>());

function memAllow(key: string, limit: number, windowSeconds: number): boolean {
  const now = Date.now();
  const entry = mem.get(key);
  if (!entry || entry.resetAt < now) {
    mem.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= limit;
}

/**
 * Rate limit sencillo por acción + identidad. Fail-open si no hay Redis.
 * Devuelve `true` si la petición está permitida.
 */
export async function allowAuthAttempt(
  action: string,
  identity: string,
  limit: number,
  windowSeconds: number,
): Promise<boolean> {
  const safeIdentity = (identity || 'unknown').slice(0, 120);
  const key = `auth:rl:${action}:${safeIdentity}`;
  const client = getRedis();
  if (!client) return memAllow(key, limit, windowSeconds);
  try {
    const count = await client.incr(key);
    if (count === 1) await client.expire(key, windowSeconds);
    return Number(count) <= limit;
  } catch {
    return memAllow(key, limit, windowSeconds);
  }
}

export function clientIp(req: Request): string {
  const headers = req.headers;
  const forwarded = headers.get('x-forwarded-for');
  if (forwarded) return forwarded.split(',')[0].trim();
  return headers.get('x-real-ip') || 'unknown';
}
