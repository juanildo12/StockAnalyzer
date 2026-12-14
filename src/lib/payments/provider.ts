import {
  createCheckoutSession as createLsCheckoutSession,
  createLifetimeCheckoutSession as createLsLifetimeCheckoutSession,
  createPortalSession as createLsPortalSession,
  handleWebhook as handleLsWebhook,
  PLANS,
  verifyWebhookSignature as verifyLsSignature,
  type CheckoutSessionResult,
  type PlanTier,
} from "@/src/lib/payments/stripe";
import {
  createCreemCheckoutSession,
  createCreemLifetimeCheckoutSession,
  createCreemPortalSession,
  handleCreemWebhook,
  verifyCreemSignature,
} from "@/src/lib/payments/creem";
import {
  createPolarCheckoutSession,
  createPolarLifetimeCheckoutSession,
  createPolarPortalSession,
  handlePolarWebhook,
  verifyPolarSignature,
} from "@/src/lib/payments/polar";
import { getLifetimeConfig } from "@/src/lib/payments/lifetime";
import type { PolarWebhookHeaders } from "@/src/lib/payments/polarMapping";
import {
  createWhopCheckoutSession,
  createWhopPortalSession,
  handleWhopWebhook,
  verifyWhopSignature,
} from "@/src/lib/payments/whop";
import { isWhopEvent, type WhopWebhookHeaders } from "@/src/lib/payments/whopMapping";
import { getSubscriptionByUser } from "@/src/lib/payments/subscriptionStore";

export { PLANS };
export type { CheckoutSessionResult, PlanTier, PolarWebhookHeaders };

export type PaymentProvider = "creem" | "lemonsqueezy" | "polar" | "whop";

export interface WebhookHeaders {
  id?: string | null;
  timestamp?: string | null;
  signature?: string | null;
}

export interface WebhookSignatures {
  creem?: string | null;
  lemonsqueezy?: string | null;
  polar?: WebhookHeaders | null;
  whop?: WhopWebhookHeaders | null;
}

export function getPaymentProvider(): PaymentProvider {
  const configured = process.env.PAYMENT_PROVIDER?.trim().toLowerCase();
  if (configured === "whop") return "whop";
  if (configured === "polar") return "polar";
  if (configured === "creem") return "creem";
  if (configured === "lemonsqueezy" || configured === "ls") return "lemonsqueezy";
  if (
    process.env.WHOP_API_KEY &&
    !process.env.CREEM_API_KEY &&
    !process.env.POLAR_ACCESS_TOKEN &&
    !process.env.LEMONSQUEEZY_API_KEY
  ) {
    return "whop";
  }
  if (process.env.CREEM_API_KEY && !process.env.POLAR_ACCESS_TOKEN && !process.env.LEMONSQUEEZY_API_KEY) {
    return "creem";
  }
  if (process.env.POLAR_ACCESS_TOKEN && !process.env.CREEM_API_KEY && !process.env.LEMONSQUEEZY_API_KEY) {
    return "polar";
  }
  return "lemonsqueezy";
}

export function inferPaymentProvider(subscriptionId?: string | null): PaymentProvider {
  if (!subscriptionId) return getPaymentProvider();
  if (subscriptionId.startsWith("mem_")) return "whop";
  if (subscriptionId.startsWith("sub_")) return "creem";
  if (
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      subscriptionId
    )
  ) {
    return "polar";
  }
  return "lemonsqueezy";
}

export async function createCheckoutSession(
  userId: string,
  email: string,
  plan: PlanTier
): Promise<CheckoutSessionResult> {
  const provider = getPaymentProvider();
  if (provider === "whop") return createWhopCheckoutSession(userId, email, plan);
  if (provider === "polar") return createPolarCheckoutSession(userId, email, plan);
  if (provider === "creem") return createCreemCheckoutSession(userId, email, plan);
  return createLsCheckoutSession(userId, email, plan);
}

export async function createLifetimeCheckoutSession(
  userId: string,
  email: string
): Promise<CheckoutSessionResult> {
  const lifetime = getLifetimeConfig();
  if (!lifetime.enabled) {
    throw new Error("Lifetime checkout is not configured");
  }
  if (lifetime.provider === "manual") {
    return { url: lifetime.paymentUrl, testMode: false };
  }
  if (lifetime.provider === "creem") {
    return createCreemLifetimeCheckoutSession(userId, email);
  }
  if (lifetime.provider === "polar") {
    return createPolarLifetimeCheckoutSession(userId, email);
  }
  if (lifetime.provider === "lemonsqueezy") {
    return createLsLifetimeCheckoutSession(userId, email);
  }
  throw new Error(`Lifetime checkout is not available for provider: ${lifetime.provider}`);
}

export async function createPortalSession(userId: string): Promise<string> {
  const subscription = await getSubscriptionByUser(userId);
  const provider =
    subscription?.provider === "whop" ||
    subscription?.provider === "polar" ||
    subscription?.provider === "creem" ||
    subscription?.provider === "lemonsqueezy"
      ? subscription.provider
      : inferPaymentProvider(subscription?.providerSubscriptionId);

  if (provider === "whop") return createWhopPortalSession(userId);
  if (provider === "polar") return createPolarPortalSession(userId);
  if (provider === "creem") return createCreemPortalSession(userId);
  return createLsPortalSession(userId);
}

export function verifyWebhookSignature(
  body: string,
  signatures: string | WebhookSignatures
): boolean {
  if (typeof signatures === "string") return verifyLsSignature(body, signatures);
  if (signatures.whop?.id || signatures.whop?.timestamp || signatures.whop?.signature) {
    if (verifyWhopSignature(body, signatures.whop)) return true;
  }
  if (signatures.polar?.id || signatures.polar?.timestamp || signatures.polar?.signature) {
    if (verifyPolarSignature(body, signatures.polar)) return true;
  }
  if (signatures.creem && verifyCreemSignature(body, signatures.creem)) return true;
  if (signatures.lemonsqueezy && verifyLsSignature(body, signatures.lemonsqueezy)) return true;
  return false;
}

function isPolarEvent(event: any): boolean {
  if (typeof event?.type !== "string") return false;
  return (
    event.type === "customer.state_changed" ||
    event.type.startsWith("subscription.") ||
    event.type.startsWith("checkout.") ||
    event.type.startsWith("order.") ||
    Array.isArray(event?.data?.active_subscriptions)
  );
}

export async function handleWebhook(event: any, headers?: WebhookHeaders | null): Promise<void> {
  if (isWhopEvent(event)) return handleWhopWebhook(event);
  if (event?.eventType) return handleCreemWebhook(event);
  if (isPolarEvent(event)) return handlePolarWebhook(event, headers);
  if (event?.meta?.event_name) return handleLsWebhook(event);
  throw new Error("Unknown webhook event structure");
}
