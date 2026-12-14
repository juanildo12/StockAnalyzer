import crypto from "crypto";

export type PolarDbStatus = "active" | "trial" | "past_due" | "canceling" | "expired";

export interface PolarPeriod {
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAt: Date | null;
}

export interface PolarWebhookHeaders {
  id?: string | null;
  timestamp?: string | null;
  signature?: string | null;
}

function dateOrNull(value: unknown): Date | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    const date = new Date(value < 1e12 ? value * 1000 : value);
    return Number.isFinite(date.getTime()) ? date : null;
  }
  if (typeof value !== "string" && !(value instanceof Date)) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? date : null;
}

function activeSubscriptions(obj: any): any[] {
  const candidates = [obj?.active_subscriptions, obj?.data?.active_subscriptions];
  for (const candidate of candidates) {
    if (Array.isArray(candidate) && candidate.length) return candidate;
  }
  return [];
}

function subscriptionSource(obj: any): any {
  const subs = activeSubscriptions(obj);
  if (subs.length) return subs[0];
  return obj?.subscription ?? obj?.data?.subscription ?? obj?.data ?? obj;
}

export function polarPeriod(obj: any): PolarPeriod {
  const source = subscriptionSource(obj);
  const currentPeriodStart = dateOrNull(
    source?.current_period_start ??
      source?.current_period_started_at ??
      source?.started_at ??
      obj?.current_period_start
  );
  const currentPeriodEnd = dateOrNull(
    source?.current_period_end ??
      source?.current_period_end_at ??
      source?.ends_at ??
      obj?.current_period_end
  );
  const cancelAt =
    dateOrNull(source?.cancel_at ?? obj?.cancel_at) ??
    (source?.cancel_at_period_end === true ? currentPeriodEnd : null);
  return { currentPeriodStart, currentPeriodEnd, cancelAt };
}

export function polarDbStatus(eventType: string): PolarDbStatus | null {
  switch (eventType) {
    case "subscription.active":
    case "subscription.cycled":
    case "subscription.resumed":
    case "subscription.uncanceled":
    case "subscription.updated":
    case "checkout.updated":
    case "order.paid":
      return "active";
    case "subscription.past_due":
      return "past_due";
    case "subscription.paused":
    case "subscription.revoked":
    case "subscription.canceled":
      return "expired";
    default:
      return null;
  }
}

function rawStatus(obj: any): string {
  const source = subscriptionSource(obj);
  const status = source?.status ?? obj?.status ?? obj?.data?.status;
  return typeof status === "string" ? status.toLowerCase() : "";
}

function statusForEvent(eventType: string, obj: any, fallback: PolarDbStatus | null) {
  const status = rawStatus(obj);
  if (eventType === "subscription.updated" || eventType === "customer.state_changed") {
    if (status === "trialing") return "trial" as PolarDbStatus;
    if (status === "past_due") return "past_due" as PolarDbStatus;
    if (status === "canceled" || status === "revoked" || status === "paused") return "expired" as PolarDbStatus;
    if (status === "active") return "active" as PolarDbStatus;
  }
  return fallback;
}

export function mapPolarProductToPlan(
  productId: unknown,
  plans: Record<string, { polarProductId?: string | null; productId?: string | null }>
): string | null {
  if (productId == null) return null;
  const id = String(productId);
  if (!id || id === "undefined" || id === "null") return null;
  for (const [key, config] of Object.entries(plans)) {
    const configured = config.polarProductId ?? config.productId;
    if (configured && String(configured) === id) return key;
  }
  return null;
}

export function polarMetadata(obj: any): Record<string, any> {
  const candidates = [
    obj?.metadata,
    obj?.data?.metadata,
    obj?.subscription?.metadata,
    obj?.data?.subscription?.metadata,
    obj?.order?.metadata,
    obj?.data?.order?.metadata,
    obj?.customer?.metadata,
    obj?.data?.customer?.metadata,
    obj?.data?.checkout?.metadata,
  ];
  for (const candidate of candidates) {
    if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) return candidate;
  }
  return {};
}

function firstString(values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

export function polarUserId(obj: any): string | null {
  const metadata = polarMetadata(obj);
  return firstString([
    metadata.app_user_id,
    metadata.userId,
    metadata.external_customer_id,
    obj?.external_customer_id,
    obj?.external_id,
    obj?.data?.external_customer_id,
    obj?.data?.external_id,
    obj?.customer?.external_id,
    obj?.data?.customer?.external_id,
    obj?.data?.checkout?.external_customer_id,
  ]);
}

export function polarUserPlan(obj: any): string | null {
  const plan = polarMetadata(obj).plan;
  return typeof plan === "string" && plan.trim() ? plan.trim() : null;
}

export function polarUserEmail(obj: any): string | null {
  const email = firstString([
    obj?.customer?.email,
    obj?.data?.customer?.email,
    obj?.customer_email,
    obj?.data?.customer_email,
    obj?.email,
    obj?.data?.email,
  ]);
  return email ? email.toLowerCase() : null;
}

export function polarEventId(event: any, headers?: PolarWebhookHeaders | null): string | null {
  return firstString([headers?.id, event?.headers?.["webhook-id"], event?.id]);
}

export function polarSubscriptionId(obj: any): string | null {
  const subs = activeSubscriptions(obj);
  if (subs.length && subs[0]?.id != null) return String(subs[0].id);
  const source = subscriptionSource(obj);
  return firstString([
    source?.subscription_id != null ? String(source.subscription_id) : null,
    source?.id != null ? String(source.id) : null,
    obj?.subscription_id != null ? String(obj.subscription_id) : null,
    obj?.data?.subscription_id != null ? String(obj.data.subscription_id) : null,
  ]);
}

export function polarCustomerId(obj: any): string | null {
  return firstString([
    obj?.customer?.id != null ? String(obj.customer.id) : null,
    obj?.data?.customer?.id != null ? String(obj.data.customer.id) : null,
    obj?.customer_id != null ? String(obj.customer_id) : null,
    obj?.data?.customer_id != null ? String(obj.data.customer_id) : null,
    obj?.id != null && (obj?.external_id || obj?.external_customer_id) ? String(obj.id) : null,
    obj?.data?.id != null && obj?.data?.active_subscriptions ? String(obj.data.id) : null,
  ]);
}

export function polarOrderId(obj: any): string | null {
  return firstString([
    obj?.order?.id != null ? String(obj.order.id) : null,
    obj?.data?.order?.id != null ? String(obj.data.order.id) : null,
    obj?.order_id != null ? String(obj.order_id) : null,
    obj?.data?.order_id != null ? String(obj.data.order_id) : null,
    obj?.object === "order" && obj?.id != null ? String(obj.id) : null,
  ]);
}

export interface PolarLifetimeOrder {
  userId: string | null;
  email: string | null;
  orderId: string | null;
  productId: string;
}

export function parsePolarLifetimeOrder(
  event: any,
  productId: string
): PolarLifetimeOrder | null {
  if (!productId || event?.type !== "order.paid") return null;
  const data = event?.data;
  if (!data || polarProductId(data) !== productId) return null;

  const orderIdRaw =
    polarOrderId(data) ?? (data?.id != null ? String(data.id) : null);

  return {
    userId: polarUserId(data),
    email: polarUserEmail(data),
    orderId: orderIdRaw ? String(orderIdRaw) : null,
    productId,
  };
}

export function polarProductId(obj: any): string | null {
  const subs = activeSubscriptions(obj);
  if (subs.length && subs[0]?.product_id != null) return String(subs[0].product_id);
  const source = subscriptionSource(obj);
  return firstString([
    source?.product_id != null ? String(source.product_id) : null,
    source?.product?.id != null ? String(source.product.id) : null,
    obj?.product_id != null ? String(obj.product_id) : null,
    obj?.data?.product_id != null ? String(obj.data.product_id) : null,
    obj?.product?.id != null ? String(obj.product.id) : null,
    obj?.data?.product?.id != null ? String(obj.data.product.id) : null,
  ]);
}

function planRank(plan: string): number {
  if (plan === "enterprise") return 3;
  if (plan === "elite") return 2;
  if (plan === "pro") return 1;
  return 0;
}

export interface PolarSubscriptionPatch {
  plan: string;
  status: PolarDbStatus;
  currentPeriodStart?: Date | null;
  currentPeriodEnd?: Date | null;
  cancelAt?: Date | null;
  providerSubscriptionId?: string | null;
  providerCustomerId?: string | null;
  providerProductId?: string | null;
}

export function buildPolarSubscriptionPatch(
  eventType: string,
  obj: any,
  opts: {
    existingPlan?: string | null;
    existingPeriodEnd?: Date | string | null;
    plans: Record<string, { polarProductId?: string | null; productId?: string | null }>;
  }
): PolarSubscriptionPatch | null {
  if (eventType === "customer.state_changed") {
    const subs = activeSubscriptions(obj);
    const common = {
      providerCustomerId: polarCustomerId(obj),
      providerSubscriptionId: subs[0]?.id != null ? String(subs[0].id) : undefined,
      providerProductId: subs[0]?.product_id != null ? String(subs[0].product_id) : undefined,
    };
    if (!subs.length) return { plan: "free", status: "expired", ...common };

    const best = [...subs].sort((a, b) => {
      const aPlan = mapPolarProductToPlan(a?.product_id, opts.plans) || "free";
      const bPlan = mapPolarProductToPlan(b?.product_id, opts.plans) || "free";
      return planRank(bPlan) - planRank(aPlan);
    })[0];
    const period = polarPeriod(best);
    const mapped =
      mapPolarProductToPlan(polarProductId(best), opts.plans) ||
      polarUserPlan(obj) ||
      opts.existingPlan ||
      "free";
    const raw = rawStatus(best);
    const status =
      (raw === "canceled" && best?.cancel_at_period_end === true
        ? ("canceling" as PolarDbStatus)
        : statusForEvent(eventType, best, "active")) || "active";
    const finalStatus: PolarDbStatus =
      status === "canceling" && period.currentPeriodEnd && period.currentPeriodEnd.getTime() > Date.now()
        ? "canceling"
        : status === "canceling"
          ? "expired"
          : status;
    return {
      plan: finalStatus === "expired" ? "free" : mapped,
      status: finalStatus,
      ...period,
      providerSubscriptionId: best?.id != null ? String(best.id) : common.providerSubscriptionId,
      providerCustomerId: common.providerCustomerId,
      providerProductId: best?.product_id != null ? String(best.product_id) : common.providerProductId,
    };
  }

  if (eventType === "checkout.updated" || eventType === "order.paid") {
    const status = String(obj?.status ?? obj?.data?.status ?? "").toLowerCase();
    if (status && status !== "succeeded" && status !== "paid") return null;
  }

  const fallback = polarDbStatus(eventType);
  const status = statusForEvent(eventType, obj, fallback);
  if (!status) return null;

  const period = polarPeriod(obj);
  const mapped = mapPolarProductToPlan(polarProductId(obj), opts.plans);
  const basePlan = mapped || polarUserPlan(obj) || opts.existingPlan || "free";
  const common = {
    providerSubscriptionId: polarSubscriptionId(obj),
    providerCustomerId: polarCustomerId(obj),
    providerProductId: polarProductId(obj),
  };

  if ((eventType === "checkout.updated" || eventType === "order.paid") && !common.providerSubscriptionId) {
    return null;
  }

  if (eventType === "subscription.canceled") {
    const end = period.currentPeriodEnd || dateOrNull(opts.existingPeriodEnd);
    if (end && end.getTime() > Date.now()) {
      return {
        plan: basePlan,
        status: "canceling",
        currentPeriodEnd: end,
        cancelAt: period.cancelAt || end,
        ...common,
      };
    }
    return { plan: "free", status: "expired", ...period, ...common };
  }

  if (status === "expired") {
    return { plan: "free", status: "expired", ...period, ...common };
  }

  return { plan: basePlan, status, ...period, ...common };
}

function timingSafeEqualStrings(expected: string, provided: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyPolarSignature(
  body: string,
  headers: PolarWebhookHeaders | null | undefined,
  secret: string | undefined = process.env.POLAR_WEBHOOK_SECRET
): boolean {
  const id = headers?.id?.trim();
  const timestamp = headers?.timestamp?.trim();
  const signature = headers?.signature?.trim();
  if (!id || !timestamp || !signature || !secret) return false;

  const timestampSeconds = Number(timestamp);
  if (!Number.isFinite(timestampSeconds)) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - timestampSeconds) > 300) return false;

  const signed = `${id}.${timestamp}.${body}`;
  const keys: Buffer[] = [];
  if (secret.startsWith("whsec_")) {
    try {
      const decoded = Buffer.from(secret.slice("whsec_".length), "base64");
      if (decoded.length) keys.push(decoded);
    } catch {
      keys.push(Buffer.from(secret, "utf8"));
    }
  }
  keys.push(Buffer.from(secret, "utf8"));

  const provided = signature
    .split(/\s+/)
    .map((value) => value.trim())
    .filter((value) => value.toLowerCase().startsWith("v1,"))
    .map((value) => value.slice(3));

  if (!provided.length) return false;

  for (const key of keys) {
    const expected = crypto.createHmac("sha256", key).update(signed).digest("base64");
    for (const candidate of provided) {
      if (timingSafeEqualStrings(expected, candidate)) return true;
    }
  }
  return false;
}
