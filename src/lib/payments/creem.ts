import {
  buildCreemSubscriptionPatch,
  creemCustomerId,
  creemEventId,
  creemOrderId,
  creemSubscriptionId,
  creemUserEmail,
  creemUserId,
  parseCreemLifetimeOrder,
  verifyCreemSignature,
} from "@/src/lib/payments/creemMapping";
import {
  getLifetimeConfig,
  LIFETIME_GRANT_PLAN,
  LIFETIME_STATUS,
} from "@/src/lib/payments/lifetime";
import { recordLifetimePurchase } from "@/src/lib/payments/lifetimeStore";
import {
  PLANS,
  type CheckoutSessionResult,
  type PlanTier,
} from "@/src/lib/payments/stripe";
import {
  getSubscriptionByProvider,
  getSubscriptionByUser,
  rememberEmail,
  resolveUserId,
  saveSubscription,
  type SubscriptionRecord,
} from "@/src/lib/payments/subscriptionStore";
import { cacheGet, cacheSet } from "@/src/lib/cache";

export { verifyCreemSignature };

export interface CreemConfig {
  apiKey: string;
  baseUrl: string;
  testMode: boolean;
}

export function getCreemConfig(): CreemConfig {
  const apiKey = process.env.CREEM_API_KEY || "";
  const testMode =
    process.env.CREEM_TEST_MODE === "1" || apiKey.startsWith("creem_test_") || !apiKey;
  return {
    apiKey,
    baseUrl: testMode ? "https://test-api.creem.io" : "https://api.creem.io",
    testMode,
  };
}

async function creemFetch(path: string, options?: RequestInit): Promise<any> {
  const config = getCreemConfig();
  if (!config.apiKey) throw new Error("CREEM_API_KEY is not configured");
  const res = await fetch(`${config.baseUrl}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "x-api-key": config.apiKey,
      ...options?.headers,
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Creem API error ${res.status}: ${body}`);
  }
  return res.json();
}

export async function createCreemCheckoutSession(
  userId: string,
  email: string,
  plan: PlanTier
): Promise<CheckoutSessionResult> {
  const config = getCreemConfig();
  const productId = PLANS[plan].productId;
  if (!productId) throw new Error(`No Creem product ID for plan: ${plan}`);

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://stock-analyzer-new.vercel.app";
  const data = await creemFetch("/v1/checkouts", {
    method: "POST",
    body: JSON.stringify({
      product_id: productId,
      customer: { email },
      success_url: `${appUrl}/settings/billing?success=true&provider=creem`,
      metadata: {
        app_user_id: userId,
        plan,
      },
    }),
  });

  await rememberEmail(userId, email);
  return {
    url: data.checkout_url,
    testMode: config.testMode,
  };
}

export async function createCreemLifetimeCheckoutSession(
  userId: string,
  email: string
): Promise<CheckoutSessionResult> {
  const config = getCreemConfig();
  const lifetime = getLifetimeConfig();
  if (!lifetime.enabled || lifetime.provider !== "creem" || !lifetime.productId) {
    throw new Error("Lifetime checkout is not configured for Creem");
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://stock-analyzer-new.vercel.app";
  const data = await creemFetch("/v1/checkouts", {
    method: "POST",
    body: JSON.stringify({
      product_id: lifetime.productId,
      customer: { email },
      success_url: `${appUrl}/lifetime?success=true&provider=creem`,
      metadata: {
        app_user_id: userId,
        plan: "lifetime",
      },
    }),
  });

  await rememberEmail(userId, email);
  return {
    url: data.checkout_url,
    testMode: config.testMode,
  };
}

export async function createCreemPortalSession(userId: string): Promise<string> {
  const subscription = await getSubscriptionByUser(userId);
  const customerId = subscription?.providerCustomerId;
  if (!customerId) throw new Error("No Creem customer found");

  const data = await creemFetch("/v1/customers/billing", {
    method: "POST",
    body: JSON.stringify({ customer_id: customerId }),
  });
  return data.customer_portal_link;
}

export async function handleCreemWebhook(event: any): Promise<void> {
  const eventName = event?.eventType;
  const obj = event?.object;
  if (!eventName || !obj) throw new Error("Invalid Creem event structure");

  const eventId = creemEventId(event);
  if (eventId) {
    const seen = await cacheGet<string>(`webhook:creem:${eventId}`);
    if (seen) return;
  }

  const providerSubscriptionId = creemSubscriptionId(obj);
  const email = creemUserEmail(obj);
  const userId = await resolveUserId({ userId: creemUserId(obj), email });
  const existing = userId
    ? await getSubscriptionByUser(userId)
    : providerSubscriptionId
      ? await getSubscriptionByProvider(providerSubscriptionId)
      : null;

  const lifetime = getLifetimeConfig();
  const lifetimeOrder = parseCreemLifetimeOrder(
    event,
    lifetime.provider === "creem" ? lifetime.productId : ""
  );
  if (lifetimeOrder) {
    if ((existing?.status || "").toLowerCase() === LIFETIME_STATUS) return;
    const finalUserId = userId || existing?.userId;
    if (!finalUserId) {
      console.warn("[Creem Webhook] Lifetime order without userId:", lifetimeOrder.orderId);
      return;
    }

    const record: SubscriptionRecord = {
      ...(existing || {}),
      userId: finalUserId,
      email: existing?.email || email || lifetimeOrder.email,
      provider: "creem",
      plan: LIFETIME_GRANT_PLAN,
      status: LIFETIME_STATUS,
      providerCustomerId: creemCustomerId(obj) || existing?.providerCustomerId,
      providerSubscriptionId: lifetimeOrder.orderId
        ? `lifetime_${lifetimeOrder.orderId}`
        : existing?.providerSubscriptionId,
      legacyProviderSubscriptionId:
        existing?.providerSubscriptionId &&
        !String(existing.providerSubscriptionId).startsWith("lifetime_")
          ? existing.providerSubscriptionId
          : existing?.legacyProviderSubscriptionId,
      providerProductId: lifetimeOrder.productId || existing?.providerProductId,
      orderId: lifetimeOrder.orderId || existing?.orderId,
      cancelAt: null,
      updatedAt: new Date(),
    };

    await saveSubscription(record);
    await recordLifetimePurchase(lifetimeOrder.orderId);
    if (eventId) {
      await cacheSet(`webhook:creem:${eventId}`, finalUserId, 60 * 60 * 24 * 30);
    }
    return;
  }

  if ((existing?.status || "").toLowerCase() === "lifetime") return;

  const patch = buildCreemSubscriptionPatch(eventName, obj, {
    existingPlan: existing?.plan,
    existingPeriodEnd: existing?.currentPeriodEnd,
    plans: PLANS as Record<string, { productId?: string | null }>,
  });
  if (!patch) return;

  const finalUserId = userId || existing?.userId;
  if (!finalUserId) {
    console.warn("[Creem Webhook] No userId and no existing subscription:", providerSubscriptionId);
    return;
  }

  const record: SubscriptionRecord = {
    ...(existing || {}),
    userId: finalUserId,
    email: existing?.email || email,
    provider: "creem",
    legacyProviderSubscriptionId:
      existing?.provider && existing.provider !== "creem"
        ? existing.providerSubscriptionId
        : existing?.legacyProviderSubscriptionId,
    plan: patch.plan,
    status: patch.status,
    providerCustomerId: patch.providerCustomerId || existing?.providerCustomerId,
    providerSubscriptionId:
      patch.providerSubscriptionId || providerSubscriptionId || existing?.providerSubscriptionId,
    providerProductId: patch.providerProductId || existing?.providerProductId,
    currentPeriodStart: patch.currentPeriodStart ?? existing?.currentPeriodStart,
    currentPeriodEnd: patch.currentPeriodEnd ?? existing?.currentPeriodEnd,
    cancelAt: patch.cancelAt ?? existing?.cancelAt,
    orderId: creemOrderId(obj) || existing?.orderId,
    updatedAt: new Date(),
  };

  await saveSubscription(record);
  if (eventId) await cacheSet(`webhook:creem:${eventId}`, finalUserId, 60 * 60 * 24 * 30);
}
