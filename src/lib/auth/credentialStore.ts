import { Redis } from '@upstash/redis';
import { randomBytes } from 'crypto';

// Password hashes y tokens de reset. Se guardan en Redis (Upstash) en producción.
// En local, si Upstash no está configurado, se usa un Map de proceso para poder
// probar el flujo sin base de datos nueva (no persiste entre reinicios).

const PASSWORD_TTL_SECONDS = 60 * 60 * 24 * 365 * 5; // 5 años
const RESET_TTL_SECONDS = 60 * 30; // 30 min
const PREFIX = 'auth';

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

type MemEntry = { value: string; expiresAt: number };
const globalStore = globalThis as unknown as { __prospectorAuthStore?: Map<string, MemEntry> };
const mem = (globalStore.__prospectorAuthStore ??= new Map<string, MemEntry>());

function memGet(key: string): string | null {
  const entry = mem.get(key);
  if (!entry) return null;
  if (entry.expiresAt < Date.now()) {
    mem.delete(key);
    return null;
  }
  return entry.value;
}

function memSet(key: string, value: string, ttl: number) {
  mem.set(key, { value, expiresAt: Date.now() + ttl * 1000 });
}

async function read(key: string): Promise<string | null> {
  const client = getRedis();
  if (!client) return memGet(key);
  try {
    const value = await client.get<string>(key);
    return typeof value === 'string' ? value : value == null ? null : String(value);
  } catch (error) {
    console.warn('[Auth] credential read failed:', error);
    return memGet(key);
  }
}

async function write(key: string, value: string, ttl: number): Promise<void> {
  const client = getRedis();
  if (!client) {
    memSet(key, value, ttl);
    return;
  }
  try {
    await client.set(key, value, { ex: ttl });
  } catch (error) {
    console.warn('[Auth] credential write failed:', error);
    memSet(key, value, ttl);
  }
}

async function remove(key: string): Promise<void> {
  const client = getRedis();
  if (client) {
    try {
      await client.del(key);
    } catch (error) {
      console.warn('[Auth] credential delete failed:', error);
    }
  }
  mem.delete(key);
}

function passwordKey(email: string) {
  return `${PREFIX}:pw:${email.toLowerCase()}`;
}

export async function getPasswordHash(email: string): Promise<string | null> {
  return read(passwordKey(email));
}

export async function setPasswordHash(email: string, hash: string): Promise<void> {
  await write(passwordKey(email), hash, PASSWORD_TTL_SECONDS);
}

export async function deletePasswordHash(email: string): Promise<void> {
  await remove(passwordKey(email));
}

export function createResetToken(): string {
  return randomBytes(32).toString('hex');
}

export async function setResetToken(token: string, email: string): Promise<void> {
  await write(`${PREFIX}:reset:${token}`, email.toLowerCase(), RESET_TTL_SECONDS);
}

/** Devuelve el email asociado y consume el token (un solo uso). */
export async function consumeResetToken(token: string): Promise<string | null> {
  const key = `${PREFIX}:reset:${token}`;
  const email = await read(key);
  if (!email) return null;
  await remove(key);
  return email;
}
