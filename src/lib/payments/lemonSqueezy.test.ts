import { describe, expect, it } from 'vitest';
import {
  buildLsSubscriptionPatch,
  lsDbStatus,
  lsEventId,
  lsPeriod,
  mapVariantToPlan,
} from '@/src/lib/payments/lemonSqueezy';
import { resolvePlan } from '@/src/lib/plan';

const plans = {
  pro: { variantId: '111' },
  elite: { variantId: '222' },
  enterprise: { variantId: '333' },
};

describe('LemonSqueezy helpers', () => {
  it('maps variant ids to plans using env-derived config', () => {
    expect(mapVariantToPlan('222', plans)).toBe('elite');
    expect(mapVariantToPlan(111, plans)).toBe('pro');
    expect(mapVariantToPlan('999', plans)).toBeNull();
    expect(mapVariantToPlan(undefined, plans)).toBeNull();
  });

  it('uses created_at as period start and renews_at as period end', () => {
    const p = lsPeriod({
      created_at: '2026-01-01T00:00:00Z',
      renews_at: '2026-02-01T00:00:00Z',
      ends_at: null,
    });
    expect(p.currentPeriodStart?.toISOString()).toBe('2026-01-01T00:00:00.000Z');
    expect(p.currentPeriodEnd?.toISOString()).toBe('2026-02-01T00:00:00.000Z');
    expect(p.cancelAt).toBeNull();
  });

  it('maps LS statuses to internal statuses', () => {
    expect(lsDbStatus('active')).toBe('active');
    expect(lsDbStatus('past_due')).toBe('past_due');
    expect(lsDbStatus('cancelled')).toBe('canceling');
    expect(lsDbStatus('expired')).toBe('expired');
    expect(lsDbStatus('paused')).toBe('paused');
  });

  it('extracts event ids from both formats', () => {
    expect(lsEventId({ id: 'evt_1' })).toBe('evt_1');
    expect(lsEventId({ meta: { event_id: 'evt_2' } })).toBe('evt_2');
    expect(lsEventId({})).toBeNull();
  });

  it('builds subscription_created patch with mapped plan', () => {
    const patch = buildLsSubscriptionPatch(
      'subscription_created',
      {
        variant_id: '222',
        status: 'active',
        created_at: '2026-01-01T00:00:00Z',
        renews_at: '2026-02-01T00:00:00Z',
        product_id: 'p1',
        subscription_id: 'sub1',
      },
      { plans }
    );
    expect(patch).toMatchObject({
      plan: 'elite',
      status: 'active',
      providerSubscriptionId: 'sub1',
      providerProductId: 'p1',
      variantId: '222',
    });
  });

  it('keeps paid access until ends_at on cancellation', () => {
    const patch = buildLsSubscriptionPatch(
      'subscription_cancelled',
      { ends_at: '2026-12-31T00:00:00Z' },
      { existingPlan: 'pro', plans }
    );
    expect(patch?.plan).toBe('pro');
    expect(patch?.status).toBe('canceling');
    expect(patch?.cancelAt?.toISOString()).toBe('2026-12-31T00:00:00.000Z');
  });

  it('downgrades immediately on subscription_expired', () => {
    const patch = buildLsSubscriptionPatch(
      'subscription_expired',
      {},
      { existingPlan: 'elite', plans }
    );
    expect(patch?.plan).toBe('free');
    expect(patch?.status).toBe('expired');
  });

  it('ignores unknown event names', () => {
    expect(buildLsSubscriptionPatch('order_created', {}, { plans })).toBeNull();
  });
});

describe('resolvePlan status handling', () => {
  it('keeps access while a cancellation period is active', () => {
    const info = resolvePlan({
      plan: 'pro',
      status: 'canceling',
      currentPeriodEnd: new Date(Date.now() + 86400000).toISOString(),
    });
    expect(info.plan).toBe('pro');
    expect(info.expired).toBe(false);
  });

  it('downgrades once the cancellation period ended', () => {
    const info = resolvePlan({
      plan: 'pro',
      status: 'canceling',
      currentPeriodEnd: new Date(Date.now() - 86400000).toISOString(),
    });
    expect(info.plan).toBe('free');
    expect(info.expired).toBe(true);
  });

  it('downgrades expired trials and expired subscriptions', () => {
    expect(resolvePlan({ plan: 'elite', status: 'expired' }).plan).toBe('free');
    expect(resolvePlan({ plan: 'elite', status: 'expired_trial' }).plan).toBe('free');
  });

  it('keeps paid plan on past_due, as Stripe-style grace period', () => {
    expect(resolvePlan({ plan: 'pro', status: 'past_due' }).plan).toBe('pro');
  });
});
