import crypto from "crypto";
import { describe, expect, it } from "vitest";
import {
  buildWhopSubscriptionPatch,
  isWhopEvent,
  mapWhopVariantToPlan,
  verifyWhopSignature,
  whopCustomerId,
  whopEventId,
  whopMetadata,
  whopPeriod,
  whopProductId,
  whopSubscriptionId,
  whopUserEmail,
  whopUserId,
} from "@/src/lib/payments/whopMapping";
import { resolvePlan } from "@/src/lib/plan";

const plans = {
  pro: { whopVariantId: "plan_pro" },
  elite: { whopVariantId: "plan_elite" },
  enterprise: { whopVariantId: "plan_enterprise" },
};

function signature(body: string, id: string, timestamp: string, secret: string) {
  return `v1,${crypto.createHmac("sha256", secret).update(`${id}.${timestamp}.${body}`).digest("base64")}`;
}

function membership(overrides: Record<string, unknown> = {}) {
  return {
    id: "mem_1",
    status: "active",
    member_id: "mber_1",
    user_id: "user_whop",
    product_id: "prod_1",
    variant_id: "plan_elite",
    metadata: { app_user_id: "user_1", plan: "elite", email: "USER@Example.com" },
    current_period_start: "2026-01-01T00:00:00.000Z",
    current_period_end: new Date(Date.now() + 86_400_000).toISOString(),
    cancel_at_period_end: false,
    ...overrides,
  };
}

describe("Whop helpers", () => {
  it("recognizes Whop webhook events", () => {
    expect(isWhopEvent({ type: "membership.updated" })).toBe(true);
    expect(isWhopEvent({ type: "payment.succeeded" })).toBe(true);
    expect(isWhopEvent({ type: "subscription.updated" })).toBe(false);
    expect(isWhopEvent({ meta: { event_name: "subscription_updated" } })).toBe(false);
  });

  it("maps Whop variants to plans", () => {
    expect(mapWhopVariantToPlan("plan_elite", plans)).toBe("elite");
    expect(mapWhopVariantToPlan("plan_unknown", plans)).toBeNull();
    expect(mapWhopVariantToPlan(null, plans)).toBeNull();
  });

  it("extracts identity and IDs from membership events", () => {
    const event = { id: "msg_1", type: "membership.updated", data: membership() };
    expect(whopMetadata(event)).toMatchObject({ app_user_id: "user_1", plan: "elite" });
    expect(whopUserId(event)).toBe("user_1");
    expect(whopUserEmail(event)).toBe("user@example.com");
    expect(whopSubscriptionId(event)).toBe("mem_1");
    expect(whopCustomerId(event)).toBe("mber_1");
    expect(whopProductId(event)).toBe("prod_1");
    expect(whopEventId(event)).toBe("msg_1");
  });

  it("builds an active patch from membership.updated", () => {
    const event = { id: "msg_1", type: "membership.updated", data: membership() };
    const patch = buildWhopSubscriptionPatch("membership.updated", event, { plans });
    expect(patch).toMatchObject({
      plan: "elite",
      status: "active",
      providerSubscriptionId: "mem_1",
      providerCustomerId: "mber_1",
      providerProductId: "prod_1",
      variantId: "plan_elite",
    });
    expect(patch?.currentPeriodEnd?.toISOString()).toBe(event.data.current_period_end);
    expect(resolvePlan(patch || null).plan).toBe("elite");
  });

  it("keeps scheduled cancellations paid until period end", () => {
    const event = {
      id: "msg_2",
      type: "membership.updated",
      data: membership({ cancel_at_period_end: true }),
    };
    const patch = buildWhopSubscriptionPatch("membership.updated", event, { plans });
    expect(patch).toMatchObject({ plan: "elite", status: "canceling" });
    expect(patch?.cancelAt?.toISOString()).toBe(event.data.current_period_end);
    expect(resolvePlan(patch || null).plan).toBe("elite");
    expect(resolvePlan(patch || null).expired).toBe(false);
  });

  it("revokes canceled memberships and handles activation without status", () => {
    const canceled = {
      type: "membership.updated",
      data: membership({ status: "canceled" }),
    };
    expect(
      buildWhopSubscriptionPatch("membership.updated", canceled, { plans })
    ).toMatchObject({ plan: "free", status: "expired" });

    const activated = {
      type: "membership.activated",
      data: membership({ status: undefined }),
    };
    expect(
      buildWhopSubscriptionPatch("membership.activated", activated, { plans })
    ).toMatchObject({ plan: "elite", status: "active" });
  });

  it("uses expires_at when there is no billing period", () => {
    const expiresAt = new Date(Date.now() + 86_400_000).toISOString();
    const period = whopPeriod({ data: membership({ current_period_end: null, expires_at: expiresAt }) });
    expect(period.currentPeriodEnd?.toISOString()).toBe(expiresAt);
  });

  it("does not fabricate subscription state from payment events", () => {
    const patch = buildWhopSubscriptionPatch(
      "payment.succeeded",
      { id: "msg_3", type: "payment.succeeded", data: { id: "pay_1", amount: 4900 } },
      { plans }
    );
    expect(patch).toBeNull();
  });

  it("verifies Standard Webhooks signatures with the raw ws_ secret", () => {
    const secret = "ws_test_secret";
    const body = JSON.stringify({ type: "membership.updated" });
    const id = "msg_1";
    const timestamp = String(Math.floor(Date.now() / 1000));
    const headers = { id, timestamp, signature: signature(body, id, timestamp, secret) };
    expect(verifyWhopSignature(body, headers, secret)).toBe(true);
    expect(verifyWhopSignature(`${body} `, headers, secret)).toBe(false);
    expect(verifyWhopSignature(body, { ...headers, id: "msg_2" }, secret)).toBe(false);
    expect(verifyWhopSignature(body, { ...headers, timestamp: "1" }, secret)).toBe(false);
    expect(verifyWhopSignature(body, null, secret)).toBe(false);
    expect(verifyWhopSignature(body, headers, "")).toBe(false);
  });
});
