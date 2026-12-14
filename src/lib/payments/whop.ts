import crypto from "crypto";
import {
  buildWhopSubscriptionPatch,
  whopCustomerId,
  whopEventId,
  whopOrderId,
  whopProductId,
  whopSubscriptionId,
  whopUserEmail,
  whopUserId,
  verifyWhopSignature,
} from "@/src/lib/payments/whopMapping";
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

export { verifyWhopSignature };

export interface WhopConfig {
  apiKey: string;
  baseUrl: string;
  accountId: string;
  apiVersionDate: string;
  testMode: boolean;
}

export function getWhopConfig(): WhopConfig {
  const environment = (process.env.WHOP_ENVIRONMENT || "sandbox").trim().toLowerCase();
  const testMode = process.env.WHOP_TEST_MODE === "1" || environment === "sandbox";
  return {
    apiKey: process.env.WHOP_API_KEY || "",
    baseUrl:
      process.env.WHOP_BASE_URL ||
      (testMode ? "https://sandbox-api.whop.com/api/v1" : "https://api.whop.com/api/v1"),
    accountId: process.env.WHOP_ACCOUNT_ID || "",
    apiVersionDate: process.env.WHOP_API_VERSION_DATE || "2026-11-25",
    testMode,
  };
}

async function whopFetch(path: string, options?: RequestInit): Promise<any> {
  const config = getWhopConfig();
  if (!config.apiKey) throw new Error("WHOP_API_KEY is not configured");
  const res = await fetch(`${config.baseUrl}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${config.apiKey}`,
      "Api-Version-Date": config.apiVersionDate,
      "Content-Type": "application/json",
      ...options?.headers,
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Whop API error ${res.status}: ${body}`);
  }
  return res.json();
}

export async function createWhopCheckoutSession(
  userId: string,
  email: string,
  plan: PlanTier
): Promise<CheckoutSessionResult> {
  const config = getWhopConfig();
  const variantId = PLANS[plan].whopVariantId;
  if (!variantId) throw new Error(`No Whop variant ID for plan: ${plan}`);

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://stock-analyzer-new.vercel.app";
  const data = await whopFetch("/checkout_configurations", {
    method: "POST",
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({
      ...(config.accountId ? { account_id: config.accountId } : {}),
      variant_id: variantId,
      mode: "payment",
      redirect_url: `${appUrl}/settings/billing?success=true&provider=whop`,
      metadata: {
        app_user_id: userId,
        plan,
        email,
      },
    }),
  });

  const url = typeof data?.purchase_url === "string" ? data.purchase_url : null;
  if (!url) throw new Error("Whop checkout configuration has no purchase URL");

  await rememberEmail(userId, email);
  return { url, testMode: config.testMode };
}

export async function createWhopPortalSession(userId: string): Promise<string> {
  const subscription = await getSubscriptionByUser(userId);
  if (
    subscription?.provider &&
    subscription.provider !== "whop" &&
    subscription.provider !== "legacy"
  ) {
    throw new Error(`Subscription belongs to ${subscription.provider}, not Whop`);
  }

  const membershipId = subscription?.providerSubscriptionId;
  if (!membershipId?.startsWith("mem_")) {
    throw new Error("No Whop membership found");
  }

  const data = await whopFetch(`/memberships/${encodeURIComponent(membershipId)}`);
  const manageUrl =
    typeof data?.manage_url === "string"
      ? data.manage_url
      : typeof data?.membership?.manage_url === "string"
        ? data.membership.manage_url
        : null;
  if (!manageUrl) throw new Error("Whop manage URL is unavailable");
  return manageUrl;
}

export async function handleWhopWebhook(event: any): Promise<void> {
  const eventType = event?.type;
  const data = event?.data;
  if (!eventType || !data) throw new Error("Invalid Whop event structure");

  const eventId = whopEventId(event);
  if (eventId) {
    const seen = await cacheGet<string>(`webhook:whop:${eventId}`);
    if (seen) return;
  }

  const providerSubscriptionId = whopSubscriptionId(event);
  const email = whopUserEmail(event);
  const userId = await resolveUserId({ userId: whopUserId(event), email });
  const existing = userId
    ? await getSubscriptionByUser(userId)
    : providerSubscriptionId
      ? await getSubscriptionByProvider(providerSubscriptionId)
      : null;
  if ((existing?.status || "").toLowerCase() === "lifetime") return;

  const patch = buildWhopSubscriptionPatch(eventType, event, {
    existingPlan: existing?.plan,
    existingPeriodEnd: existing?.currentPeriodEnd,
    plans: PLANS as Record<string, { whopVariantId?: string | null }>,
  });
  if (!patch) return;

  const finalUserId = userId || existing?.userId;
  if (!finalUserId) {
    console.warn("[Whop Webhook] No userId and no existing subscription:", providerSubscriptionId);
    return;
  }

  const record: SubscriptionRecord = {
    ...(existing || {}),
    userId: finalUserId,
    email: existing?.email || email,
    provider: "whop",
    legacyProviderSubscriptionId:
      existing?.provider && existing.provider !== "whop"
        ? existing.providerSubscriptionId
        : existing?.legacyProviderSubscriptionId,
    plan: patch.plan,
    status: patch.status,
    providerCustomerId: patch.providerCustomerId || whopCustomerId(event) || existing?.providerCustomerId,
    providerSubscriptionId:
      patch.providerSubscriptionId || providerSubscriptionId || existing?.providerSubscriptionId,
    providerProductId: patch.providerProductId || whopProductId(event) || existing?.providerProductId,
    variantId: patch.variantId || existing?.variantId,
    orderId: patch.orderId || whopOrderId(event) || existing?.orderId,
    currentPeriodStart: patch.currentPeriodStart ?? existing?.currentPeriodStart,
    currentPeriodEnd: patch.currentPeriodEnd ?? existing?.currentPeriodEnd,
    cancelAt: patch.cancelAt ?? existing?.cancelAt,
    updatedAt: new Date(),
  };

  await saveSubscription(record);
  if (eventId) await cacheSet(`webhook:whop:${eventId}`, finalUserId, 60 * 60 * 24 * 30);
}
