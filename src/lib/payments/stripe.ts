import crypto from "crypto";
import { cacheGet, cacheSet } from "@/src/lib/cache";
import {
  buildLsSubscriptionPatch,
  lsEventId,
  lsUserEmail,
  lsUserId,
} from "@/src/lib/payments/lemonSqueezy";
import { getLifetimeConfig, parseLsLifetimeOrder } from "@/src/lib/payments/lifetime";
import { recordLifetimePurchase } from "@/src/lib/payments/lifetimeStore";
import {
  getSubscriptionByProvider,
  getSubscriptionByUser,
  rememberEmail,
  resolveUserId,
  saveSubscription,
  type SubscriptionRecord,
} from "@/src/lib/payments/subscriptionStore";

// ─── Plan Configuration ──────────────────────────────────────────────────────
// Tier hierarchy: free(0) → pro(1) → elite(2) → enterprise(3)
// Pricing optimized for LTV: Free builds habit → Pro creates dependency → Elite maximizes ARPU

export const PLANS = {
  free: {
    name: "Free",
    price: 0,
    variantId: null,
    productId: null,
    polarProductId: null,
    whopVariantId: null,
    features: [
      "Full app with daily limits",
      "5 stock scores/day",
      "5 trade picks scans/day",
      "5 morning briefings/day",
      "5 screener runs/day",
      "3 advanced queries/day (AI, backtest, options, gamma)",
      "3 watchlist slots",
      "2 price alerts",
      "Market overview",
      "Earnings calendar",
      "Daily trading challenge",
    ],
    limits: {
      dailyScores: 5,
      dailyAdvanced: 3,
      watchlist: 3,
      alerts: 2,
      screeners: "all",
      aiAnalysis: true,
      aiCoach: true,
      options: true,
      backtest: true,
      socialShare: false,
      breakoutScreener: true,
      enrichedData: true,
      portfolio: true,
      customAlerts: false,
      grahamAnalysis: true,
      nnwcAnalysis: true,
      mlClassification: true,
    },
  },
  pro: {
    name: "Pro",
    price: 49,
    variantId: process.env.LEMONSQUEEZY_PRO_VARIANT_ID || "",
    productId: process.env.CREEM_PRO_PRODUCT_ID || "",
    polarProductId: process.env.POLAR_PRO_PRODUCT_ID || "",
    whopVariantId: process.env.WHOP_PRO_VARIANT_ID || "",
    features: [
      "Unlimited stock scores",
      "AI stock analysis (verdict + conviction)",
      "AI trading coach (unlimited chat)",
      "Breakout screener (multi-timeframe)",
      "Auto-share TP hits (Twitter + LinkedIn + Discord)",
      "Full backtesting suite",
      "Real-time morning briefing",
      "50 watchlist slots",
      "20 active alerts",
      "All 6 training difficulty tiers",
      "120 req/min API rate",
    ],
    limits: {
      dailyScores: Infinity,
      watchlist: 50,
      alerts: 20,
      screeners: "all",
      aiAnalysis: true,
      aiCoach: true,
      options: false,
      backtest: true,
      socialShare: true,
      breakoutScreener: true,
      enrichedData: false,
      portfolio: false,
      customAlerts: false,
      grahamAnalysis: false,
      nnwcAnalysis: false,
      mlClassification: false,
    },
  },
  elite: {
    name: "Elite",
    price: 99,
    variantId: process.env.LEMONSQUEEZY_ELITE_VARIANT_ID || "",
    productId: process.env.CREEM_ELITE_PRODUCT_ID || "",
    polarProductId: process.env.POLAR_ELITE_PRODUCT_ID || "",
    whopVariantId: process.env.WHOP_ELITE_VARIANT_ID || "",
    features: [
      "Everything in Pro",
      "Options analysis (12+ strategies)",
      "Options screener (IV, Greeks, unusual volume)",
      "Graham value analysis",
      "Net-net working capital screeners",
      "Enriched data (sentiment, insider, institutional)",
      "ML signal classification (neural network)",
      "Portfolio tracker (multi-position P&L)",
      "Custom alert strategies (define your rules)",
      "Unlimited social share",
      "300 req/min API rate",
      "Weekly performance report",
    ],
    limits: {
      dailyScores: Infinity,
      watchlist: Infinity,
      alerts: Infinity,
      screeners: "all",
      aiAnalysis: true,
      aiCoach: true,
      options: true,
      backtest: true,
      socialShare: true,
      breakoutScreener: true,
      enrichedData: true,
      portfolio: true,
      customAlerts: true,
      grahamAnalysis: true,
      nnwcAnalysis: true,
      mlClassification: true,
    },
  },
  enterprise: {
    name: "Enterprise",
    price: 0,
    variantId: process.env.LEMONSQUEEZY_ENTERPRISE_VARIANT_ID || "",
    productId: process.env.CREEM_ENTERPRISE_PRODUCT_ID || "",
    polarProductId: process.env.POLAR_ENTERPRISE_PRODUCT_ID || "",
    whopVariantId: process.env.WHOP_ENTERPRISE_VARIANT_ID || "",
    features: [
      "Everything in Elite",
      "White-label API",
      "Multi-seat (up to 20)",
      "Custom scoring models",
      "Historical data export",
      "Priority support (2h SLA)",
      "Custom integrations (TradeStation, IBKR, webhooks)",
      "Compliance dashboard",
      "Dedicated infrastructure",
    ],
    limits: {
      dailyScores: Infinity,
      watchlist: Infinity,
      alerts: Infinity,
      screeners: "all",
      aiAnalysis: true,
      aiCoach: true,
      options: true,
      backtest: true,
      socialShare: true,
      breakoutScreener: true,
      enrichedData: true,
      portfolio: true,
      customAlerts: true,
      grahamAnalysis: true,
      nnwcAnalysis: true,
      mlClassification: true,
    },
  },
} as const;

export type PlanTier = keyof typeof PLANS;

// ─── LemonSqueezy API Client ─────────────────────────────────────────────────

const LS_API = "https://api.lemonsqueezy.com/v1";

function lsHeaders() {
  return {
    Authorization: `Bearer ${process.env.LEMONSQUEEZY_API_KEY}`,
    "Content-Type": "application/json",
    Accept: "application/vnd.api+json",
  };
}

async function lsFetch(path: string, options?: RequestInit) {
  const res = await fetch(`${LS_API}${path}`, {
    ...options,
    headers: { ...lsHeaders(), ...options?.headers },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`LemonSqueezy API error ${res.status}: ${body}`);
  }
  return res.json();
}

// ─── Checkout ────────────────────────────────────────────────────────────────

export interface CheckoutSessionResult {
  url: string;
  testMode: boolean;
}

export async function createCheckoutSession(
  userId: string,
  email: string,
  plan: PlanTier
): Promise<CheckoutSessionResult> {
  const planConfig = PLANS[plan];
  if (!planConfig.variantId) {
    throw new Error(`No LemonSqueezy variant ID for plan: ${plan}`);
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://stock-analyzer-new.vercel.app";

  const data = await lsFetch("/checkouts", {
    method: "POST",
    headers: {
      "Content-Type": "application/vnd.api+json",
    },
    body: JSON.stringify({
      data: {
        type: "checkouts",
        attributes: {
          checkout_data: {
            email,
            custom: {
              userId,
              plan,
            },
          },
          product_options: {
            redirect_url: `${appUrl}/settings/billing?success=true`,
          },
          ...(process.env.LEMONSQUEEZY_TEST_MODE === "1" ? { test_mode: true } : {}),
        },
        relationships: {
          store: {
            data: {
              type: "stores",
              id: process.env.LEMONSQUEEZY_STORE_ID,
            },
          },
          variant: {
            data: {
              type: "variants",
              id: planConfig.variantId,
            },
          },
        },
      },
    }),
  });

  await rememberEmail(userId, email);
  return {
    url: data.data.attributes.url,
    testMode: data.data.attributes.test_mode === true,
  };
}

export async function createLifetimeCheckoutSession(
  userId: string,
  email: string
): Promise<CheckoutSessionResult> {
  const lifetime = getLifetimeConfig();
  if (!lifetime.enabled) {
    throw new Error("Lifetime checkout is not configured");
  }

  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://stock-analyzer-new.vercel.app";

  const data = await lsFetch("/checkouts", {
    method: "POST",
    headers: {
      "Content-Type": "application/vnd.api+json",
    },
    body: JSON.stringify({
      data: {
        type: "checkouts",
        attributes: {
          checkout_data: {
            email,
            custom: {
              userId,
              plan: "lifetime",
            },
          },
          product_options: {
            redirect_url: `${appUrl}/lifetime?success=true`,
          },
          ...(process.env.LEMONSQUEEZY_TEST_MODE === "1" ? { test_mode: true } : {}),
        },
        relationships: {
          store: {
            data: {
              type: "stores",
              id: process.env.LEMONSQUEEZY_STORE_ID,
            },
          },
          variant: {
            data: {
              type: "variants",
              id: lifetime.variantId,
            },
          },
        },
      },
    }),
  });

  await rememberEmail(userId, email);
  return {
    url: data.data.attributes.url,
    testMode: data.data.attributes.test_mode === true,
  };
}

// ─── Customer Portal ─────────────────────────────────────────────────────────

export async function createPortalSession(userId: string): Promise<string> {
  const subscription = await getSubscriptionByUser(userId);
  const providerSubscriptionId =
    subscription?.legacyProviderSubscriptionId || subscription?.providerSubscriptionId;

  if (!providerSubscriptionId) {
    throw new Error("No LemonSqueezy subscription found");
  }

  const data = await lsFetch(
    `/subscriptions/${providerSubscriptionId}/portal`
  );

  return data.data.attributes.urls.customer_portal;
}

// ─── Webhook Verification ────────────────────────────────────────────────────

export function verifyWebhookSignature(
  body: string,
  signature: string | null
): boolean {
  if (!signature) return false;
  const secret = process.env.LEMONSQUEEZY_WEBHOOK_SECRET;
  if (!secret) return false;

  const hmac = crypto.createHmac("sha256", secret);
  hmac.update(body);
  const digest = Buffer.from(hmac.digest("hex"));
  const provided = Buffer.from(signature);
  if (digest.length !== provided.length) return false;
  return crypto.timingSafeEqual(digest, provided);
}

// ─── Webhook Handler ─────────────────────────────────────────────────────────

export async function handleWebhook(event: any): Promise<void> {
  const eventName = event?.meta?.event_name;
  const attrs = event?.data?.attributes;

  if (!eventName || !attrs) {
    throw new Error("Invalid LemonSqueezy event structure");
  }

  const eventId = lsEventId(event);
  if (eventId) {
    const seen = await cacheGet<string>(`webhook:lemonsqueezy:${eventId}`);
    if (seen) return;
  }

  const providerId = event.data?.id != null ? String(event.data.id) : null;
  const email = lsUserEmail(attrs);
  const userId = await resolveUserId({ userId: lsUserId(attrs), email });
  const existing = userId
    ? await getSubscriptionByUser(userId)
    : providerId
      ? await getSubscriptionByProvider(providerId)
      : null;

  const lifetime = getLifetimeConfig();
  const lifetimeOrder = parseLsLifetimeOrder(event, lifetime.variantId);
  if (eventName === "order_created") {
    if (!lifetimeOrder) return;
    const finalUserId = userId || existing?.userId;
    if (!finalUserId) {
      console.warn("[LemonSqueezy Webhook] Lifetime order without userId:", providerId);
      return;
    }
    const record: SubscriptionRecord = {
      ...(existing || {}),
      userId: finalUserId,
      email: existing?.email || email || lifetimeOrder.email,
      provider: "lemonsqueezy",
      plan: "elite",
      status: "lifetime",
      providerSubscriptionId: lifetimeOrder.orderId
        ? `lifetime_${lifetimeOrder.orderId}`
        : existing?.providerSubscriptionId,
      legacyProviderSubscriptionId:
        existing?.providerSubscriptionId &&
        !String(existing.providerSubscriptionId).startsWith("lifetime_")
          ? existing.providerSubscriptionId
          : existing?.legacyProviderSubscriptionId,
      providerProductId: lifetimeOrder.productId || existing?.providerProductId,
      variantId: lifetimeOrder.variantId,
      orderId: lifetimeOrder.orderId || existing?.orderId,
      cancelAt: null,
      updatedAt: new Date(),
    };
    await saveSubscription(record);
    await recordLifetimePurchase(lifetimeOrder.orderId);
    if (eventId) {
      await cacheSet(`webhook:lemonsqueezy:${eventId}`, finalUserId, 60 * 60 * 24 * 30);
    }
    return;
  }

  // Un lifetime no debe volver a un estado mensual por eventos antiguos.
  if ((existing?.status || "").toLowerCase() === "lifetime") return;

  const patch = buildLsSubscriptionPatch(eventName, attrs, {
    existingPlan: existing?.plan,
    existingPeriodEnd: existing?.currentPeriodEnd,
    plans: PLANS as Record<string, { variantId?: string | null }>,
  });
  if (!patch) return;

  const finalUserId = userId || existing?.userId;
  if (!finalUserId) {
    console.warn("[LemonSqueezy Webhook] No userId and no existing subscription:", providerId);
    return;
  }

  const providerSubscriptionId = patch.providerSubscriptionId || providerId || existing?.providerSubscriptionId;
  const record: SubscriptionRecord = {
    ...(existing || {}),
    userId: finalUserId,
    email: existing?.email || email,
    provider: "lemonsqueezy",
    plan: patch.plan,
    status: patch.status,
    providerCustomerId: existing?.providerCustomerId,
    providerSubscriptionId,
    providerProductId: patch.providerProductId || existing?.providerProductId,
    variantId: patch.variantId || existing?.variantId,
    currentPeriodStart: patch.currentPeriodStart ?? existing?.currentPeriodStart,
    currentPeriodEnd: patch.currentPeriodEnd ?? existing?.currentPeriodEnd,
    cancelAt: patch.cancelAt ?? existing?.cancelAt,
    orderId: attrs.order_id != null ? String(attrs.order_id) : existing?.orderId,
    updatedAt: new Date(),
  };

  await saveSubscription(record);
  if (eventId) await cacheSet(`webhook:lemonsqueezy:${eventId}`, finalUserId, 60 * 60 * 24 * 30);
}
