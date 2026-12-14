import { cacheGet, cacheSet } from "@/src/lib/cache";
import {
  computeLifetimeSeats,
  getLifetimeConfig,
  LIFETIME_STATUS,
  type LifetimeSeats,
} from "@/src/lib/payments/lifetime";
import type { SubscriptionRecord } from "@/src/lib/payments/subscriptionStore";

const TAKEN_KEY = "lifetime:seats:taken";
const TAKEN_TTL = 60 * 60 * 24 * 365 * 5;

async function db() {
  if (!process.env.DATABASE_URL) return null;
  const { prisma } = await import("@/src/lib/prisma");
  return prisma;
}

export function isLifetimeSubscription(
  subscription: Pick<SubscriptionRecord, "status"> | null | undefined
): boolean {
  return (subscription?.status || "").toLowerCase() === LIFETIME_STATUS;
}

export async function getLifetimeTaken(): Promise<{
  taken: number;
  source: "db" | "redis" | "none";
}> {
  const client = await db();
  if (client) {
    try {
      const taken = await client.subscriptions.count({
        where: { status: LIFETIME_STATUS },
      });
      return { taken, source: "db" };
    } catch (err) {
      console.warn(
        "[Lifetime] DB seat count failed:",
        err instanceof Error ? err.message : err
      );
    }
  }

  const cached = await cacheGet<number | string>(TAKEN_KEY);
  const taken = Number(cached);
  if (Number.isFinite(taken) && taken >= 0) {
    return { taken, source: "redis" };
  }
  return { taken: 0, source: "none" };
}

export async function getLifetimeSeats(): Promise<
  LifetimeSeats & { source: "db" | "redis" | "none" }
> {
  const config = getLifetimeConfig();
  const { taken, source } = await getLifetimeTaken();
  return { ...computeLifetimeSeats(config.seatCap, taken), source };
}

export async function recordLifetimePurchase(orderId: string | null): Promise<void> {
  if (!orderId) return;
  const client = await db();
  if (client) return;
  const cached = Number(await cacheGet<number | string>(TAKEN_KEY));
  const next = (Number.isFinite(cached) && cached >= 0 ? cached : 0) + 1;
  await cacheSet(TAKEN_KEY, next, TAKEN_TTL);
}
