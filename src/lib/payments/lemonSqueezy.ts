export type LsStatus =
  | 'active' | 'past_due' | 'cancelled' | 'expired' | 'paused' | 'unverified' | 'canceling';

export interface LsDateAttrs {
  created_at?: string | null;
  renews_at?: string | null;
  ends_at?: string | null;
  updated_at?: string | null;
}

export interface LsPeriod {
  currentPeriodStart: Date | null;
  currentPeriodEnd: Date | null;
  cancelAt: Date | null;
}

function dateOrNull(v: unknown): Date | null {
  if (typeof v !== 'string' && !(v instanceof Date)) return null;
  const d = new Date(v);
  return Number.isFinite(d.getTime()) ? d : null;
}

export function lsPeriod(attrs: LsDateAttrs): LsPeriod {
  const created = dateOrNull(attrs.created_at);
  const renews = dateOrNull(attrs.renews_at);
  const ends = dateOrNull(attrs.ends_at);
  return {
    currentPeriodStart: created || renews,
    currentPeriodEnd: renews || ends,
    cancelAt: ends,
  };
}

export function lsDbStatus(status: unknown): LsStatus {
  const s = typeof status === 'string' ? status.toLowerCase() : '';
  if (s === 'cancelled' || s === 'canceled') return 'canceling';
  if (s === 'expired' || s === 'unpaid') return 'expired';
  if (s === 'past_due') return 'past_due';
  if (s === 'paused') return 'paused';
  if (s === 'unverified') return 'unverified';
  return 'active';
}

export function mapVariantToPlan(
  variantId: unknown,
  plans: Record<string, { variantId?: string | null }>
): string | null {
  if (variantId == null) return null;
  const id = String(variantId);
  if (!id || id === 'undefined' || id === 'null') return null;
  for (const [key, config] of Object.entries(plans)) {
    if (config.variantId && String(config.variantId) === id) return key;
  }
  return null;
}

export function lsUserId(attrs: any): string | null {
  const id = attrs?.custom_data?.userId;
  if (typeof id === 'string' && id.trim()) return id.trim();
  return null;
}

export function lsUserEmail(attrs: any): string | null {
  const email = attrs?.user_email;
  if (typeof email === 'string' && email.trim()) return email.trim().toLowerCase();
  return null;
}

export function lsEventId(event: any): string | null {
  const id = event?.id || event?.meta?.event_id;
  return typeof id === 'string' && id.trim() ? id.trim() : null;
}

export interface LsSubscriptionPatch {
  plan: string;
  status: string;
  currentPeriodStart?: Date | null;
  currentPeriodEnd?: Date | null;
  cancelAt?: Date | null;
  providerSubscriptionId?: string | null;
  providerProductId?: string | null;
  variantId?: string | null;
}

export function buildLsSubscriptionPatch(
  eventName: string,
  attrs: any,
  opts: {
    existingPlan?: string | null;
    existingPeriodEnd?: Date | string | null;
    plans: Record<string, { variantId?: string | null }>;
  }
): LsSubscriptionPatch | null {
  const period = lsPeriod(attrs || {});
  const mapped = mapVariantToPlan(attrs?.variant_id, opts.plans);
  const basePlan = mapped || opts.existingPlan || 'free';
  const providerSubscriptionId = attrs?.subscription_id != null
    ? String(attrs.subscription_id)
    : null;
  const providerProductId = attrs?.product_id != null ? String(attrs.product_id) : null;
  const variantId = attrs?.variant_id != null ? String(attrs.variant_id) : null;
  const common = { providerSubscriptionId, providerProductId, variantId };

  switch (eventName) {
    case 'subscription_created':
    case 'subscription_updated': {
      const status = lsDbStatus(attrs?.status);
      return {
        plan: status === 'expired' ? 'free' : basePlan,
        status,
        ...period,
        ...common,
      };
    }
    case 'subscription_cancelled': {
      const end = period.cancelAt || period.currentPeriodEnd
        || (opts.existingPeriodEnd ? new Date(opts.existingPeriodEnd) : null);
      return {
        plan: basePlan,
        status: 'canceling',
        currentPeriodEnd: end,
        cancelAt: period.cancelAt || end,
        ...common,
      };
    }
    case 'subscription_expired':
      return { plan: 'free', status: 'expired', ...common };
    case 'subscription_payment_failed':
      return { plan: basePlan, status: 'past_due', ...common };
    case 'subscription_payment_success':
      return { plan: basePlan, status: 'active', ...period, ...common };
    default:
      return null;
  }
}
