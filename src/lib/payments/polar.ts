import {
  buildPolarSubscriptionPatch,
  polarCustomerId,
  polarEventId,
  polarOrderId,
  parsePolarLifetimeOrder,
  polarUserId,
  polarUserEmail,
  type PolarWebhookHeaders,
  verifyPolarSignature,
} from "@/src/lib/payments/polarMapping";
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

export { verifyPolarSignature };

export interface PolarConfig {
  accessToken: string;
  baseUrl: string;
  apiVersion: string;
  testMode: boolean;
}

export function getPolarConfig(): PolarConfig {
  const accessToken = process.env.POLAR_ACCESS_TOKEN || "";
  const testMode =
    process.env.POLAR_TEST_MODE === "1" || process.env.POLAR_ENVIRONMENT === "sandbox";
  return {
    accessToken,
    baseUrl:
      process.env.POLAR_BASE_URL ||
      (testMode ? "https://sandbox-api.polar.sh" : "https://api.polar.sh"),
    apiVersion: process.env.POLAR_API_VERSION || "2026-10",
    testMode,
  };
}

async function polarFetch(path: string, options?: RequestInit): Promise<any> {
  const config = getPolarConfig();
  if (!config.accessToken) throw new Error("POLAR_ACCESS_TOKEN is not configured");
  const res = await fetch(`${config.baseUrl}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${config.accessToken}`,
      "Content-Type": "application/json",
      "Polar-Version": config.apiVersion,
      ...options?.headers,
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Polar API error ${res.status}: ${body}`);
  }
  return res.json();
}

export async function createPolarCheckoutSession(
  userId: string,
  email: string,
  plan: PlanTier
): Promise<CheckoutSessionResult> {
  const config = getPolarConfig();
  const productId = PLANS[plan].polarProductId;
  if (!productId) throw new Error(`No Polar product ID for plan: ${plan}`);

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://stock-analyzer-new.vercel.app";
  const data = await polarFetch("/v1/checkouts/", {
    method: "POST",
    body: JSON.stringify({
      products: [productId],
      external_customer_id: userId,
      customer_email: email,
      success_url: `${appUrl}/settings/billing?success=true&provider=polar&checkout_id={CHECKOUT_ID}`,
      return_url: `${appUrl}/settings/billing`,
      allow_trial: false,
      metadata: {
        app_user_id: userId,
        plan,
      },
    }),
  });

  await rememberEmail(userId, email);
  return {
    url: data.url,
    testMode: config.testMode,
  };
}

export async function createPolarLifetimeCheckoutSession(
  userId: string,
  email: string
): Promise<CheckoutSessionResult> {
  const config = getPolarConfig();
  const lifetime = getLifetimeConfig();
  if (!lifetime.enabled || lifetime.provider !== "polar" || !lifetime.productId) {
    throw new Error("Lifetime checkout is not configured for Polar");
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://stock-analyzer-new.vercel.app";
  const data = await polarFetch("/v1/checkouts/", {
    method: "POST",
    body: JSON.stringify({
      products: [lifetime.productId],
      external_customer_id: userId,
      customer_email: email,
      success_url: `${appUrl}/lifetime?success=true&provider=polar&checkout_id={CHECKOUT_ID}`,
      return_url: `${appUrl}/lifetime`,
      allow_trial: false,
      metadata: {
        app_user_id: userId,
        plan: "lifetime",
      },
    }),
  });

  await rememberEmail(userId, email);
  return {
    url: data.url,
    testMode: config.testMode,
  };
}

export async function createPolarPortalSession(userId: string): Promise<string> {
  const subscription = await getSubscriptionByUser(userId);
  if (
    subscription?.provider &&
    subscription.provider !== "polar" &&
    subscription.provider !== "legacy"
  ) {
    throw new Error(`Subscription belongs to ${subscription.provider}, not Polar`);
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://stock-analyzer-new.vercel.app";
  const data = await polarFetch("/v1/customer-sessions/", {
    method: "POST",
    body: JSON.stringify({
      external_customer_id: userId,
      return_url: `${appUrl}/settings/billing`,
    }),
  });
  return data.customer_portal_url;
}

export async function handlePolarWebhook(
  event: any,
  headers?: PolarWebhookHeaders | null
): Promise<void> {
  const eventType = event?.type;
  const data = event?.data;
  if (!eventType || !data) throw new Error("Invalid Polar event structure");

  const eventId = polarEventId(event, headers);
  if (eventId) {
    const seen = await cacheGet<string>(`webhook:polar:${eventId}`);
    if (seen) return;
  }

  const providerSubscriptionId = data?.active_subscriptions?.[0]?.id
    ? String(data.active_subscriptions[0].id)
    : data?.subscription_id != null
      ? String(data.subscription_id)
      : data?.id != null && data?.status
        ? String(data.id)
        : null;
  const email = polarUserEmail(data);
  const userId = await resolveUserId({ userId: polarUserId(data), email });
  const existing = userId
    ? await getSubscriptionByUser(userId)
    : providerSubscriptionId
      ? await getSubscriptionByProvider(providerSubscriptionId)
      : null;

  const lifetime = getLifetimeConfig();
  const lifetimeOrder = parsePolarLifetimeOrder(
    event,
    lifetime.provider === "polar" ? lifetime.productId : ""
  );
  if (lifetimeOrder) {
    if ((existing?.status || "").toLowerCase() === LIFETIME_STATUS) return;
    const finalUserId = userId || existing?.userId;
    if (!finalUserId) {
      console.warn("[Polar Webhook] Lifetime order without userId:", lifetimeOrder.orderId);
      return;
    }

    const record: SubscriptionRecord = {
      ...(existing || {}),
      userId: finalUserId,
      email: existing?.email || email || lifetimeOrder.email,
      provider: "polar",
      plan: LIFETIME_GRANT_PLAN,
      status: LIFETIME_STATUS,
      providerCustomerId: polarCustomerId(data) || existing?.providerCustomerId,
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
      await cacheSet(`webhook:polar:${eventId}`, finalUserId, 60 * 60 * 24 * 30);
    }
    return;
  }

  if ((existing?.status || "").toLowerCase() === "lifetime") return;

  const patch = buildPolarSubscriptionPatch(eventType, data, {
    existingPlan: existing?.plan,
    existingPeriodEnd: existing?.currentPeriodEnd,
    plans: PLANS as Record<string, { polarProductId?: string | null; productId?: string | null }>,
  });
  if (!patch) return;

  const finalUserId = userId || existing?.userId;
  if (!finalUserId) {
    console.warn("[Polar Webhook] No userId and no existing subscription:", providerSubscriptionId);
    return;
  }

  const record: SubscriptionRecord = {
    ...(existing || {}),
    userId: finalUserId,
    email: existing?.email || email,
    provider: "polar",
    legacyProviderSubscriptionId:
      existing?.provider && existing.provider !== "polar"
        ? existing.providerSubscriptionId
        : existing?.legacyProviderSubscriptionId,
    plan: patch.plan,
    status: patch.status,
    providerCustomerId: patch.providerCustomerId || polarCustomerId(data) || existing?.providerCustomerId,
    providerSubscriptionId:
      patch.providerSubscriptionId || providerSubscriptionId || existing?.providerSubscriptionId,
    providerProductId: patch.providerProductId || existing?.providerProductId,
    currentPeriodStart: patch.currentPeriodStart ?? existing?.currentPeriodStart,
    currentPeriodEnd: patch.currentPeriodEnd ?? existing?.currentPeriodEnd,
    cancelAt: patch.cancelAt ?? existing?.cancelAt,
    orderId: polarOrderId(data) || existing?.orderId,
    updatedAt: new Date(),
  };

  await saveSubscription(record);
  if (eventId) await cacheSet(`webhook:polar:${eventId}`, finalUserId, 60 * 60 * 24 * 30);
}
