import crypto from "crypto";

export type CreemDbStatus =
  | "active"
  | "trial"
  | "past_due"
  | "canceling"
  | "paused"
  | "expired";

export interface CreemPeriod {
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAt: Date | null;
}

function dateOrNull(v: unknown): Date | null {
  if (typeof v === "number" && Number.isFinite(v)) {
    const d = new Date(v < 1e12 ? v * 1000 : v);
    return Number.isFinite(d.getTime()) ? d : null;
  }
  if (typeof v !== "string" && !(v instanceof Date)) return null;
  const d = new Date(v);
  return Number.isFinite(d.getTime()) ? d : null;
}

export function creemPeriod(obj: any): CreemPeriod {
  const sub = obj?.subscription && typeof obj.subscription === "object" ? obj.subscription : obj;
  return {
    currentPeriodStart: dateOrNull(sub?.current_period_start_date || sub?.last_transaction_date),
    currentPeriodEnd: dateOrNull(sub?.current_period_end_date || sub?.next_transaction_date),
    cancelAt: dateOrNull(sub?.canceled_at),
  };
}

export function creemDbStatus(eventName: string): CreemDbStatus | null {
  switch (eventName) {
    case "checkout.completed":
    case "subscription.active":
    case "subscription.paid":
    case "subscription.update":
      return "active";
    case "subscription.trialing":
      return "trial";
    case "subscription.scheduled_cancel":
      return "canceling";
    case "subscription.paused":
      return "paused";
    case "subscription.past_due":
    case "subscription.unpaid":
    case "subscription.expired":
      return "past_due";
    case "subscription.canceled":
      return "expired";
    default:
      return null;
  }
}

export function mapCreemProductToPlan(
  productId: unknown,
  plans: Record<string, { productId?: string | null }>
): string | null {
  if (productId == null) return null;
  const id = String(productId);
  if (!id || id === "undefined" || id === "null") return null;
  for (const [key, config] of Object.entries(plans)) {
    if (config.productId && String(config.productId) === id) return key;
  }
  return null;
}

export function creemMetadata(obj: any): Record<string, any> {
  const candidates = [
    obj?.metadata,
    obj?.subscription?.metadata,
    obj?.checkout?.metadata,
    obj?.object?.metadata,
  ];
  for (const candidate of candidates) {
    if (candidate && typeof candidate === "object" && !Array.isArray(candidate)) return candidate;
  }
  return {};
}

export function creemUserId(obj: any): string | null {
  const metadata = creemMetadata(obj);
  const id = metadata.app_user_id ?? metadata.userId ?? metadata.referenceId ?? obj?.customer?.external_id;
  if (typeof id === "string" && id.trim()) return id.trim();
  return null;
}

export function creemUserPlan(obj: any): string | null {
  const plan = creemMetadata(obj).plan;
  if (typeof plan === "string" && plan.trim()) return plan.trim();
  return null;
}

export function creemUserEmail(obj: any): string | null {
  const email =
    obj?.customer?.email ||
    obj?.subscription?.customer?.email ||
    obj?.object?.customer?.email ||
    obj?.checkout?.customer?.email;
  if (typeof email === "string" && email.trim()) return email.trim().toLowerCase();
  return null;
}

export function creemEventId(event: any): string | null {
  const id = event?.id;
  return typeof id === "string" && id.trim() ? id.trim() : null;
}

export function creemSubscriptionId(obj: any): string | null {
  const sub = obj?.subscription;
  if (typeof sub === "string" && sub.trim()) return sub.trim();
  if (sub?.id != null) return String(sub.id);
  if (obj?.object === "subscription" && obj?.id != null) return String(obj.id);
  return null;
}

export function creemCustomerId(obj: any): string | null {
  const customer = obj?.customer;
  if (typeof customer === "string" && customer.trim()) return customer.trim();
  if (customer?.id != null) return String(customer.id);
  return null;
}

export function creemOrderId(obj: any): string | null {
  const order = obj?.order;
  if (typeof order === "string" && order.trim()) return order.trim();
  if (order?.id != null) return String(order.id);
  if (obj?.order_id != null) return String(obj.order_id);
  return null;
}

export function creemProductId(obj: any): string | null {
  const product =
    obj?.product ??
    obj?.product_id ??
    obj?.subscription?.product ??
    obj?.subscription?.product_id ??
    obj?.items?.[0]?.product_id;
  if (typeof product === "string" && product.trim()) return product.trim();
  if (product?.id != null) return String(product.id);
  if (obj?.object === "product" && obj?.id != null) return String(obj.id);
  return null;
}

export interface CreemLifetimeOrder {
  userId: string | null;
  email: string | null;
  orderId: string | null;
  productId: string;
}

export function parseCreemLifetimeOrder(
  event: any,
  productId: string
): CreemLifetimeOrder | null {
  if (!productId || event?.eventType !== "checkout.completed") return null;
  const obj = event?.object;
  if (!obj || creemProductId(obj) !== productId) return null;

  const orderIdRaw =
    creemOrderId(obj) ??
    (obj?.id != null ? String(obj.id) : null) ??
    (obj?.checkout?.id != null ? String(obj.checkout.id) : null);

  return {
    userId: creemUserId(obj),
    email: creemUserEmail(obj),
    orderId: orderIdRaw ? String(orderIdRaw) : null,
    productId,
  };
}

export interface CreemSubscriptionPatch {
  plan: string;
  status: string;
  currentPeriodStart?: Date | null;
  currentPeriodEnd?: Date | null;
  cancelAt?: Date | null;
  providerSubscriptionId?: string | null;
  providerCustomerId?: string | null;
  providerProductId?: string | null;
}

export function buildCreemSubscriptionPatch(
  eventName: string,
  obj: any,
  opts: {
    existingPlan?: string | null;
    existingPeriodEnd?: Date | string | null;
    plans: Record<string, { productId?: string | null }>;
  }
): CreemSubscriptionPatch | null {
  const status = creemDbStatus(eventName);
  if (!status) return null;

  const period = creemPeriod(obj);
  const mapped = mapCreemProductToPlan(creemProductId(obj), opts.plans);
  const basePlan = mapped || creemUserPlan(obj) || opts.existingPlan || "free";
  const common = {
    providerSubscriptionId: creemSubscriptionId(obj),
    providerCustomerId: creemCustomerId(obj),
    providerProductId: creemProductId(obj),
  };

  if (eventName === "checkout.completed" && !common.providerSubscriptionId) return null;

  if (eventName === "subscription.canceled") {
    return { plan: "free", status: "expired", ...period, ...common };
  }

  if (eventName === "subscription.scheduled_cancel") {
    const end = period.currentPeriodEnd || dateOrNull(opts.existingPeriodEnd);
    return {
      plan: basePlan,
      status: "canceling",
      currentPeriodEnd: end,
      cancelAt: period.cancelAt || end,
      ...common,
    };
  }

  return { plan: basePlan, status, ...period, ...common };
}

export function verifyCreemSignature(
  body: string,
  signature: string | null | undefined,
  secret: string | undefined = process.env.CREEM_WEBHOOK_SECRET
): boolean {
  if (!signature || !secret) return false;
  const digest = crypto.createHmac("sha256", secret).update(body).digest("hex");
  const computed = Buffer.from(digest);
  const provided = Buffer.from(signature.toLowerCase());
  if (computed.length !== provided.length) return false;
  return crypto.timingSafeEqual(computed, provided);
}
