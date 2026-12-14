import crypto from "crypto";
import { describe, expect, it } from "vitest";
import {
  buildPolarSubscriptionPatch,
  mapPolarProductToPlan,
  polarCustomerId,
  polarDbStatus,
  polarEventId,
  polarMetadata,
  polarPeriod,
  polarProductId,
  polarSubscriptionId,
  polarUserEmail,
  polarUserId,
  parsePolarLifetimeOrder,
  verifyPolarSignature,
} from "@/src/lib/payments/polarMapping";
import { resolvePlan } from "@/src/lib/plan";

const plans = {
  pro: { polarProductId: "pol_pro" },
  elite: { polarProductId: "pol_elite" },
  enterprise: { polarProductId: "pol_enterprise" },
};

function signature(body: string, id: string, timestamp: string, secret: string) {
  return `v1,${crypto.createHmac("sha256", Buffer.from(secret.slice(6), "base64")).update(`${id}.${timestamp}.${body}`).digest("base64")}`;
}

describe("Polar helpers", () => {
  it("maps Polar product IDs to plans", () => {
    expect(mapPolarProductToPlan("pol_elite", plans)).toBe("elite");
    expect(mapPolarProductToPlan(undefined, plans)).toBeNull();
    expect(mapPolarProductToPlan("pol_unknown", plans)).toBeNull();
  });

  it("maps Polar events to internal statuses", () => {
    expect(polarDbStatus("subscription.active")).toBe("active");
    expect(polarDbStatus("subscription.updated")).toBe("active");
    expect(polarDbStatus("subscription.past_due")).toBe("past_due");
    expect(polarDbStatus("subscription.paused")).toBe("expired");
    expect(polarDbStatus("subscription.revoked")).toBe("expired");
    expect(polarDbStatus("subscription.canceled")).toBe("expired");
    expect(polarDbStatus("product.updated")).toBeNull();
  });

  it("extracts period dates from subscription objects", () => {
    const period = polarPeriod({
      current_period_start: "2026-01-01T00:00:00.000Z",
      current_period_end: "2026-02-01T00:00:00.000Z",
      cancel_at_period_end: true,
    });
    expect(period.currentPeriodStart?.toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(period.currentPeriodEnd?.toISOString()).toBe("2026-02-01T00:00:00.000Z");
    expect(period.cancelAt?.toISOString()).toBe("2026-02-01T00:00:00.000Z");
  });

  it("extracts identity from subscription and customer state payloads", () => {
    const subscription = {
      id: "sub_1",
      customer_id: "cust_1",
      product_id: "pol_pro",
      status: "active",
      metadata: { app_user_id: "user_1", plan: "pro" },
      customer: { email: "USER@Example.com" },
    };
    expect(polarSubscriptionId(subscription)).toBe("sub_1");
    expect(polarCustomerId(subscription)).toBe("cust_1");
    expect(polarProductId(subscription)).toBe("pol_pro");
    expect(polarUserId(subscription)).toBe("user_1");
    expect(polarUserEmail(subscription)).toBe("user@example.com");
    expect(polarMetadata(subscription)).toMatchObject({ app_user_id: "user_1", plan: "pro" });
    expect(polarEventId({}, { id: "evt_1" })).toBe("evt_1");

    const state = {
      id: "cust_2",
      external_id: "user_2",
      email: "user2@example.com",
      active_subscriptions: [{ id: "sub_2", product_id: "pol_elite", status: "active" }],
    };
    expect(polarSubscriptionId(state)).toBe("sub_2");
    expect(polarCustomerId(state)).toBe("cust_2");
    expect(polarUserId(state)).toBe("user_2");
    expect(polarProductId(state)).toBe("pol_elite");

    const webhookState = {
      type: "customer.state_changed",
      data: {
        id: "cust_3",
        external_id: "user_3",
        email: "user3@example.com",
        active_subscriptions: [{ id: "sub_3", product_id: "pol_pro", status: "active" }],
      },
    };
    expect(polarUserId(webhookState)).toBe("user_3");
    expect(polarUserEmail(webhookState)).toBe("user3@example.com");
    expect(polarSubscriptionId(webhookState)).toBe("sub_3");
  });

  it("builds an active patch from subscription.active", () => {
    const patch = buildPolarSubscriptionPatch(
      "subscription.active",
      {
        id: "sub_1",
        status: "active",
        customer_id: "cust_1",
        product_id: "pol_elite",
        current_period_start: "2026-01-01T00:00:00Z",
        current_period_end: "2026-02-01T00:00:00Z",
      },
      { plans }
    );
    expect(patch).toMatchObject({
      plan: "elite",
      status: "active",
      providerSubscriptionId: "sub_1",
      providerCustomerId: "cust_1",
      providerProductId: "pol_elite",
    });
    expect(patch?.currentPeriodEnd?.toISOString()).toBe("2026-02-01T00:00:00.000Z");
  });

  it("keeps scheduled cancellation paid until period end", () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const patch = buildPolarSubscriptionPatch(
      "subscription.canceled",
      {
        id: "sub_1",
        product_id: "pol_pro",
        status: "canceled",
        current_period_end: future,
      },
      { plans }
    );
    expect(patch).toMatchObject({ plan: "pro", status: "canceling" });
    expect(patch?.cancelAt?.toISOString()).toBe(future);
    expect(resolvePlan(patch || null).plan).toBe("pro");
    expect(resolvePlan(patch || null).expired).toBe(false);
  });

  it("revokes final cancellation and paused subscriptions", () => {
    const revoked = buildPolarSubscriptionPatch("subscription.revoked", { id: "sub_1" }, { plans });
    const paused = buildPolarSubscriptionPatch(
      "subscription.paused",
      { id: "sub_1", product_id: "pol_pro" },
      { plans }
    );
    expect(revoked).toMatchObject({ plan: "free", status: "expired" });
    expect(paused).toMatchObject({ plan: "free", status: "expired" });
    expect(resolvePlan(revoked || null).plan).toBe("free");
  });

  it("derives access from customer.state_changed", () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const patch = buildPolarSubscriptionPatch(
      "customer.state_changed",
      {
        id: "cust_1",
        external_id: "user_1",
        email: "user@example.com",
        active_subscriptions: [
          { id: "sub_pro", product_id: "pol_pro", status: "active" },
          { id: "sub_elite", product_id: "pol_elite", status: "active", current_period_end: future },
        ],
      },
      { plans }
    );
    expect(patch).toMatchObject({
      plan: "elite",
      status: "active",
      providerSubscriptionId: "sub_elite",
      providerCustomerId: "cust_1",
      providerProductId: "pol_elite",
    });

    const empty = buildPolarSubscriptionPatch(
      "customer.state_changed",
      { id: "cust_1", external_id: "user_1", active_subscriptions: [] },
      { plans }
    );
    expect(empty).toMatchObject({ plan: "free", status: "expired" });
  });

  it("keeps access when state subscription is canceled at period end", () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    const patch = buildPolarSubscriptionPatch(
      "customer.state_changed",
      {
        id: "cust_1",
        active_subscriptions: [
          {
            id: "sub_1",
            product_id: "pol_pro",
            status: "canceled",
            cancel_at_period_end: true,
            current_period_end: future,
          },
        ],
      },
      { plans }
    );
    expect(patch).toMatchObject({ plan: "pro", status: "canceling" });
  });

  it("uses existing plan when the product ID is unknown", () => {
    const patch = buildPolarSubscriptionPatch(
      "subscription.paid" as any,
      { id: "sub_1", product_id: "pol_old" },
      { existingPlan: "elite", plans }
    );
    expect(patch).toBeNull();
    const updated = buildPolarSubscriptionPatch(
      "subscription.updated",
      { id: "sub_1", product_id: "pol_old", status: "active" },
      { existingPlan: "elite", plans }
    );
    expect(updated?.plan).toBe("elite");
  });

  it("verifies Standard Webhooks signatures on the raw body", () => {
    const secret = `whsec_${Buffer.from("polar-test-secret").toString("base64")}`;
    const body = JSON.stringify({ type: "subscription.active" });
    const id = "evt_1";
    const timestamp = String(Math.floor(Date.now() / 1000));
    const headers = {
      id,
      timestamp,
      signature: signature(body, id, timestamp, secret),
    };
    expect(verifyPolarSignature(body, headers, secret)).toBe(true);
    expect(verifyPolarSignature(`${body} `, headers, secret)).toBe(false);
    expect(verifyPolarSignature(body, { ...headers, id: "evt_2" }, secret)).toBe(false);
    expect(verifyPolarSignature(body, { ...headers, timestamp: "1" }, secret)).toBe(false);
    expect(verifyPolarSignature(body, null, secret)).toBe(false);
    expect(verifyPolarSignature(body, headers, "")).toBe(false);
  });

  it("verifies legacy full-string HMAC signatures", () => {
    const secret = "whsec_legacy";
    const body = JSON.stringify({ type: "subscription.active" });
    const id = "evt_legacy";
    const timestamp = String(Math.floor(Date.now() / 1000));
    const legacy = `v1,${crypto.createHmac("sha256", Buffer.from(secret, "utf8")).update(`${id}.${timestamp}.${body}`).digest("base64")}`;
    expect(
      verifyPolarSignature(
        body,
        { id, timestamp, signature: legacy },
        secret
      )
    ).toBe(true);
  });
});
