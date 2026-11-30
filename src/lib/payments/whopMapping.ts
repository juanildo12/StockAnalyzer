import crypto from "crypto";

export type WhopDbStatus = "active" | "trial" | "past_due" | "canceling" | "expired";

export interface WhopWebhookHeaders {
  id?: string | null;
  timestamp?: string | null;
  signature?: string | null;
}

export interface WhopPeriod {
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAt: Date | null;
}

export interface WhopSubscriptionPatch {
  plan: string;
  status: WhopDbStatus;
  currentPeriodStart?: Date | null;
  currentPeriodEnd?: Date | null;
  cancelAt?: Date | null;
  providerSubscriptionId?: string | null;
  providerCustomerId?: string | null;
  providerProductId?: string | null;
  variantId?: string | null;
  orderId?: string | null;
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

function firstString(values: unknown[]): string | null {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim();
    if (typeof value === "number" && Number.isFinite(value)) return String(value);
  }
  return null;
}

export function isWhopEvent(event: any): boolean {
  const type = event?.type;
  return typeof type === "string" && (type.startsWith("membership.") || type.startsWith("payment."));
}

export function whopMembership(data: any): any {
  if (!data || typeof data !== "object") return null;
  if (data?.membership && typeof data.membership === "object") return data.membership;
  if (data?.variant_id || data?.status || data?.member_id) return data;
  return null;
}

export function whopMetadata(obj: any): Record<string, any> {
  const candidates = [
    obj?.metadata,
    obj?.data?.metadata,
    obj?.data?.membership?.metadata,
    obj?.membership?.metadata,
    obj?.data?.checkout_configuration?.metadata,
    obj?.checkout_configuration?.metadata,
  ];
  for (const candidate of candidates) {
    if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) return candidate;
  }
  return {};
}

export function whopUserId(obj: any): string | null {
  const metadata = whopMetadata(obj);
  return firstString([
    metadata.app_user_id,
    metadata.userId,
    metadata.user_id,
    metadata.appUserId,
    metadata.external_customer_id,
    metadata.external_id,
  ]);
}

export function whopUserEmail(obj: any): string | null {
  const metadata = whopMetadata(obj);
  const source = whopMembership(obj?.data ?? obj);
  const email = firstString([
    metadata.email,
    metadata.userEmail,
    source?.email,
    source?.member?.email,
    source?.customer?.email,
    source?.user?.email,
    obj?.data?.email,
  ]);
  return email ? email.toLowerCase() : null;
}

export function whopUserPlan(obj: any): string | null {
  const plan = whopMetadata(obj).plan;
  return typeof plan === "string" && plan.trim() ? plan.trim() : null;
}

export function mapWhopVariantToPlan(
  variantId: unknown,
  plans: Record<string, { whopVariantId?: string | null }>
): string | null {
  if (variantId == null) return null;
  const id = String(variantId);
  if (!id) return null;
  for (const [key, config] of Object.entries(plans)) {
    if (config.whopVariantId && String(config.whopVariantId) === id) return key;
  }
  return null;
}

export function whopPeriod(obj: any): WhopPeriod {
  const source = whopMembership(obj?.data ?? obj) ?? obj;
  const currentPeriodStart = dateOrNull(
    source?.current_period_start ?? source?.current_period_started_at ?? obj?.current_period_start
  );
  const currentPeriodEnd =
    dateOrNull(source?.current_period_end ?? source?.ends_at ?? obj?.current_period_end) ??
    dateOrNull(source?.expires_at ?? obj?.expires_at);
  const cancelAt =
    dateOrNull(source?.cancel_at ?? obj?.cancel_at) ??
    (source?.cancel_at_period_end === true ? currentPeriodEnd : null) ??
    dateOrNull(source?.canceled_at ?? obj?.canceled_at);
  return { currentPeriodStart, currentPeriodEnd, cancelAt };
}

export function whopSubscriptionId(obj: any): string | null {
  const source = whopMembership(obj?.data ?? obj) ?? obj;
  return firstString([source?.id, source?.membership_id, obj?.data?.membership_id]);
}

export function whopCustomerId(obj: any): string | null {
  const source = whopMembership(obj?.data ?? obj) ?? obj;
  return firstString([source?.member_id, source?.customer_id, source?.user_id, obj?.customer_id]);
}

export function whopProductId(obj: any): string | null {
  const source = whopMembership(obj?.data ?? obj) ?? obj;
  return firstString([source?.product_id, source?.product?.id, obj?.product_id]);
}

export function whopOrderId(obj: any): string | null {
  return firstString([
    obj?.data?.payment_id,
    obj?.payment_id,
    obj?.data?.order_id,
    obj?.order_id,
    obj?.data?.membership?.payment_id,
  ]);
}

export function whopEventId(event: any, headers?: WhopWebhookHeaders | null): string | null {
  return firstString([headers?.id, event?.id]);
}

function statusForEvent(eventType: string, obj: any, period: WhopPeriod): WhopDbStatus | null {
  const source = whopMembership(obj?.data ?? obj) ?? obj;
  const raw = typeof source?.status === "string" ? source.status.toLowerCase() : "";
  if (raw === "trialing") return "trial";
  if (raw === "past_due") return "past_due";
  if (raw === "canceled" || raw === "expired" || raw === "unresolved" || raw === "scheduled") {
    return "expired";
  }
  if (raw === "active" || raw === "completed" || eventType === "membership.activated") {
    if (
      source?.cancel_at_period_end === true &&
      period.currentPeriodEnd &&
      period.currentPeriodEnd.getTime() > Date.now()
    ) {
      return "canceling";
    }
    return "active";
  }
  return null;
}

export function buildWhopSubscriptionPatch(
  eventType: string,
  obj: any,
  opts: {
    existingPlan?: string | null;
    existingPeriodEnd?: Date | string | null;
    plans: Record<string, { whopVariantId?: string | null }>;
  }
): WhopSubscriptionPatch | null {
  if (eventType !== "membership.updated" && eventType !== "membership.activated") return null;
  const source = whopMembership(obj?.data ?? obj);
  if (!source) return null;

  const period = whopPeriod(obj);
  const status = statusForEvent(eventType, obj, period);
  if (!status) return null;

  const variantId = firstString([source.variant_id, source.plan_id, obj?.variant_id]);
  const mapped = mapWhopVariantToPlan(variantId, opts.plans);
  const plan = status === "expired" ? "free" : mapped || whopUserPlan(obj) || opts.existingPlan || "free";
  const providerSubscriptionId = whopSubscriptionId(obj);
  const providerCustomerId = whopCustomerId(obj);
  const providerProductId = whopProductId(obj);

  return {
    plan,
    status,
    currentPeriodStart: period.currentPeriodStart,
    currentPeriodEnd: period.currentPeriodEnd ?? dateOrNull(opts.existingPeriodEnd),
    cancelAt: period.cancelAt,
    providerSubscriptionId,
    providerCustomerId,
    providerProductId,
    variantId,
    orderId: whopOrderId(obj),
  };
}

function timingSafeEqualStrings(expected: string, provided: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function verifyWhopSignature(
  body: string,
  headers: WhopWebhookHeaders | null | undefined,
  secret: string | undefined = process.env.WHOP_WEBHOOK_SECRET
): boolean {
  const id = headers?.id?.trim();
  const timestamp = headers?.timestamp?.trim();
  const signature = headers?.signature?.trim();
  if (!id || !timestamp || !signature || !secret) return false;

  const timestampSeconds = Number(timestamp);
  if (!Number.isFinite(timestampSeconds)) return false;
  if (Math.abs(Math.floor(Date.now() / 1000) - timestampSeconds) > 300) return false;

  const expected = crypto
    .createHmac("sha256", Buffer.from(secret, "utf8"))
    .update(`${id}.${timestamp}.${body}`)
    .digest("base64");

  return signature
    .split(/\s+/)
    .map((value) => value.trim())
    .filter((value) => value.toLowerCase().startsWith("v1,"))
    .some((value) => timingSafeEqualStrings(expected, value.slice(3)));
}
