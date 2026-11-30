import { cacheGet, cacheSet } from '@/src/lib/cache';
import type { RawSubscription } from '@/src/lib/plan';

const TTL = 60 * 60 * 24 * 365 * 5;

export interface SubscriptionRecord extends RawSubscription {
  userId: string;
  email?: string | null;
  provider?: string | null;
  legacyProviderSubscriptionId?: string | null;
  providerCustomerId?: string | null;
  providerSubscriptionId?: string | null;
  providerProductId?: string | null;
  variantId?: string | null;
  orderId?: string | null;
  currentPeriodStart?: Date | string | null;
  cancelAt?: Date | string | null;
  updatedAt?: Date | string | null;
}

type JsonRecord = Omit<SubscriptionRecord, 'currentPeriodStart' | 'currentPeriodEnd' | 'cancelAt' | 'updatedAt'> & {
  currentPeriodStart: string | null;
  currentPeriodEnd: string | null;
  cancelAt: string | null;
  updatedAt: string | null;
};

function userKey(userId: string) { return `subscription:user:${userId}`; }
function emailKey(email: string) { return `subscription:email:${email.trim().toLowerCase()}`; }
function providerKey(id: string) { return `subscription:provider:${id}`; }

function iso(v: Date | string | null | undefined): string | null {
  if (!v) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isFinite(d.getTime()) ? d.toISOString() : null;
}

function serialize(sub: SubscriptionRecord): JsonRecord {
  return {
    ...sub,
    currentPeriodStart: iso(sub.currentPeriodStart),
    currentPeriodEnd: iso(sub.currentPeriodEnd),
    cancelAt: iso(sub.cancelAt),
    updatedAt: iso(sub.updatedAt) || new Date().toISOString(),
  };
}

function deserialize(raw: JsonRecord | null): SubscriptionRecord | null {
  if (!raw) return null;
  return {
    ...raw,
    currentPeriodStart: raw.currentPeriodStart ? new Date(raw.currentPeriodStart) : null,
    currentPeriodEnd: raw.currentPeriodEnd ? new Date(raw.currentPeriodEnd) : null,
    cancelAt: raw.cancelAt ? new Date(raw.cancelAt) : null,
    updatedAt: raw.updatedAt ? new Date(raw.updatedAt) : null,
  };
}

async function db() {
  if (!process.env.DATABASE_URL) return null;
  const { prisma } = await import('@/src/lib/prisma');
  return prisma;
}

function fromDb(row: any): SubscriptionRecord | null {
  if (!row) return null;
  const providerSubscriptionId = String(row.stripeSubscriptionId || "");
  const provider = providerSubscriptionId.startsWith("mem_")
    ? "whop"
    : providerSubscriptionId.startsWith("sub_")
      ? "creem"
      : /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(providerSubscriptionId)
        ? "polar"
        : "lemonsqueezy";
  return {
    userId: row.userId,
    plan: row.plan,
    status: row.status,
    provider,
    providerCustomerId: row.stripeCustomerId,
    providerSubscriptionId: row.stripeSubscriptionId,
    currentPeriodStart: row.currentPeriodStart,
    currentPeriodEnd: row.currentPeriodEnd,
    updatedAt: row.createdAt,
  };
}

export async function rememberEmail(userId: string, email: string): Promise<void> {
  await cacheSet(emailKey(email), userId, TTL);
}

export async function getSubscriptionByUser(userId: string): Promise<SubscriptionRecord | null> {
  const client = await db();
  if (client) {
    try {
      const row = await client.subscriptions.findUnique({ where: { userId } });
      const found = fromDb(row);
      if (found) return found;
    } catch (err) {
      console.warn('[subscriptions] DB read failed:', err instanceof Error ? err.message : err);
    }
  }
  return deserialize(await cacheGet<JsonRecord>(userKey(userId)));
}

export async function getSubscriptionByEmail(email: string): Promise<SubscriptionRecord | null> {
  const client = await db();
  if (client) {
    try {
      const user = await client.users.findUnique({
        where: { email: email.trim().toLowerCase() },
        select: { id: true },
      });
      if (user) {
        const found = await getSubscriptionByUser(user.id);
        if (found) return found;
      }
    } catch (err) {
      console.warn('[subscriptions] DB email lookup failed:', err instanceof Error ? err.message : err);
    }
  }
  const userId = await cacheGet<string>(emailKey(email));
  return userId ? getSubscriptionByUser(userId) : null;
}

export async function getSubscriptionByProvider(providerId: string): Promise<SubscriptionRecord | null> {
  const client = await db();
  if (client) {
    try {
      const row = await client.subscriptions.findFirst({
        where: { stripeSubscriptionId: providerId },
      });
      const found = fromDb(row);
      if (found) return found;
    } catch (err) {
      console.warn('[subscriptions] DB provider lookup failed:', err instanceof Error ? err.message : err);
    }
  }
  const userId = await cacheGet<string>(providerKey(providerId));
  return userId ? getSubscriptionByUser(userId) : null;
}

export async function resolveUserId(input: { userId?: string | null; email?: string | null }): Promise<string | null> {
  if (input.userId) return input.userId;
  if (!input.email) return null;
  const client = await db();
  if (client) {
    try {
      const user = await client.users.findUnique({
        where: { email: input.email.trim().toLowerCase() },
        select: { id: true },
      });
      if (user) return user.id;
    } catch (err) {
      console.warn('[subscriptions] DB resolve failed:', err instanceof Error ? err.message : err);
    }
  }
  return cacheGet<string>(emailKey(input.email));
}

export async function saveSubscription(sub: SubscriptionRecord): Promise<void> {
  const client = await db();
  if (client) {
    try {
      await client.subscriptions.upsert({
        where: { userId: sub.userId },
        update: {
          stripeCustomerId: sub.providerCustomerId ?? undefined,
          stripeSubscriptionId: sub.providerSubscriptionId ?? undefined,
          plan: sub.plan || 'free',
          status: sub.status || 'active',
          currentPeriodStart: sub.currentPeriodStart ? new Date(sub.currentPeriodStart) : null,
          currentPeriodEnd: sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd) : null,
        },
        create: {
          userId: sub.userId,
          stripeCustomerId: sub.providerCustomerId ?? undefined,
          stripeSubscriptionId: sub.providerSubscriptionId ?? undefined,
          plan: sub.plan || 'free',
          status: sub.status || 'active',
          currentPeriodStart: sub.currentPeriodStart ? new Date(sub.currentPeriodStart) : null,
          currentPeriodEnd: sub.currentPeriodEnd ? new Date(sub.currentPeriodEnd) : null,
        },
      });
    } catch (err) {
      console.warn('[subscriptions] DB save failed, using Redis:', err instanceof Error ? err.message : err);
    }
  }

  await cacheSet(userKey(sub.userId), serialize(sub), TTL);
  if (sub.email) await cacheSet(emailKey(sub.email), sub.userId, TTL);
  if (sub.providerSubscriptionId) {
    await cacheSet(providerKey(sub.providerSubscriptionId), sub.userId, TTL);
  }
}

export async function patchSubscriptionByProvider(
  providerId: string,
  patch: Partial<SubscriptionRecord>
): Promise<SubscriptionRecord | null> {
  const current = await getSubscriptionByProvider(providerId);
  if (!current) return null;
  const next = { ...current, ...patch, updatedAt: new Date() };
  await saveSubscription(next);
  return next;
}
