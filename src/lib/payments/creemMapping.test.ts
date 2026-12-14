import crypto from "crypto";
import { describe, expect, it } from "vitest";
import {
  buildCreemSubscriptionPatch,
  creemDbStatus,
  creemEventId,
  creemMetadata,
  creemPeriod,
  creemProductId,
  creemSubscriptionId,
  creemUserEmail,
  creemUserId,
  mapCreemProductToPlan,
  parseCreemLifetimeOrder,
  verifyCreemSignature,
} from "@/src/lib/payments/creemMapping";
import { resolvePlan } from "@/src/lib/plan";

const plans = {
  pro: { productId: "prod_pro" },
  elite: { productId: "prod_elite" },
  enterprise: { productId: "prod_enterprise" },
};

describe("Creem helpers", () => {
  it("maps product ids to plans", () => {
    expect(mapCreemProductToPlan("prod_elite", plans)).toBe("elite");
    expect(mapCreemProductToPlan(undefined, plans)).toBeNull();
    expect(mapCreemProductToPlan("prod_unknown", plans)).toBeNull();
  });

  it("maps Creem events to internal statuses", () => {
    expect(creemDbStatus("subscription.active")).toBe("active");
    expect(creemDbStatus("subscription.paid")).toBe("active");
    expect(creemDbStatus("subscription.trialing")).toBe("trial");
    expect(creemDbStatus("subscription.scheduled_cancel")).toBe("canceling");
    expect(creemDbStatus("subscription.past_due")).toBe("past_due");
    expect(creemDbStatus("subscription.unpaid")).toBe("past_due");
    expect(creemDbStatus("subscription.expired")).toBe("past_due");
    expect(creemDbStatus("subscription.canceled")).toBe("expired");
    expect(creemDbStatus("refund.created")).toBeNull();
  });

  it("extracts period dates from subscription objects", () => {
    const period = creemPeriod({
      current_period_start_date: "2026-01-01T00:00:00.000Z",
      current_period_end_date: "2026-02-01T00:00:00.000Z",
      canceled_at: null,
    });
    expect(period.currentPeriodStart?.toISOString()).toBe("2026-01-01T00:00:00.000Z");
    expect(period.currentPeriodEnd?.toISOString()).toBe("2026-02-01T00:00:00.000Z");
    expect(period.cancelAt).toBeNull();
  });

  it("extracts subscription identity from checkout and subscription payloads", () => {
    const checkout = {
      subscription: { id: "sub_1", metadata: { app_user_id: "user_1", plan: "pro" } },
      customer: { id: "cust_1", email: "USER@Example.com" },
      product: { id: "prod_pro" },
      order: { id: "ord_1" },
    };
    expect(creemSubscriptionId(checkout)).toBe("sub_1");
    expect(creemProductId(checkout)).toBe("prod_pro");
    expect(creemUserId(checkout)).toBe("user_1");
    expect(creemUserEmail(checkout)).toBe("user@example.com");
    expect(creemMetadata(checkout)).toMatchObject({ app_user_id: "user_1", plan: "pro" });
    expect(creemEventId({ id: "evt_1" })).toBe("evt_1");
  });

  it("builds an active patch from checkout.completed", () => {
    const patch = buildCreemSubscriptionPatch(
      "checkout.completed",
      {
        subscription: {
          id: "sub_1",
          current_period_start_date: "2026-01-01T00:00:00Z",
          current_period_end_date: "2026-02-01T00:00:00Z",
        },
        customer: { id: "cust_1", email: "user@example.com" },
        product: { id: "prod_elite" },
        metadata: { app_user_id: "user_1" },
      },
      { plans }
    );
    expect(patch).toMatchObject({
      plan: "elite",
      status: "active",
      providerSubscriptionId: "sub_1",
      providerCustomerId: "cust_1",
      providerProductId: "prod_elite",
    });
    expect(patch?.currentPeriodEnd?.toISOString()).toBe("2026-02-01T00:00:00.000Z");
  });

  it("keeps scheduled cancellation paid until period end", () => {
    const patch = buildCreemSubscriptionPatch(
      "subscription.scheduled_cancel",
      {
        id: "sub_1",
        status: "scheduled_cancel",
        product: { id: "prod_pro" },
        customer: { id: "cust_1", email: "user@example.com" },
        current_period_end_date: "2026-12-31T00:00:00Z",
        canceled_at: null,
      },
      { existingPlan: "pro", plans }
    );
    expect(patch).toMatchObject({ plan: "pro", status: "canceling" });
    expect(patch?.cancelAt?.toISOString()).toBe("2026-12-31T00:00:00.000Z");
    const resolved = resolvePlan({ plan: patch?.plan, status: patch?.status, currentPeriodEnd: patch?.currentPeriodEnd });
    expect(resolved.plan).toBe("pro");
    expect(resolved.expired).toBe(false);
  });

  it("uses existing plan when the product id is unknown", () => {
    const patch = buildCreemSubscriptionPatch(
      "subscription.paid",
      {
        id: "sub_1",
        product: { id: "prod_old" },
        customer: { id: "cust_1", email: "user@example.com" },
      },
      { existingPlan: "elite", plans }
    );
    expect(patch?.plan).toBe("elite");
  });

  it("revokes final cancellation but keeps access on temporary expiration", () => {
    const canceled = buildCreemSubscriptionPatch("subscription.canceled", { id: "sub_1" }, { plans });
    const expired = buildCreemSubscriptionPatch(
      "subscription.expired",
      { id: "sub_1", product: { id: "prod_pro" } },
      { plans }
    );
    expect(canceled).toMatchObject({ plan: "free", status: "expired" });
    expect(expired).toMatchObject({ plan: "pro", status: "past_due" });
    expect(resolvePlan(canceled || null).plan).toBe("free");
    expect(resolvePlan(expired || null).plan).toBe("pro");
  });

  it("ignores unsupported events and checkout without subscription", () => {
    expect(buildCreemSubscriptionPatch("refund.created", { id: "ref_1" }, { plans })).toBeNull();
    expect(
      buildCreemSubscriptionPatch(
        "checkout.completed",
        { id: "ch_1", product: { id: "prod_pro" } },
        { plans }
      )
    ).toBeNull();
  });

  it("recognizes a matching Creem lifetime purchase", () => {
    const event = {
      eventType: "checkout.completed",
      object: {
        id: "ch_1",
        product: { id: "prod_life" },
        customer: { id: "cust_1", email: "Buyer@Example.com" },
        order: { id: "ord_1" },
        metadata: { app_user_id: "user_1", plan: "lifetime" },
      },
    };
    expect(parseCreemLifetimeOrder(event, "prod_life")).toMatchObject({
      userId: "user_1",
      email: "buyer@example.com",
      orderId: "ord_1",
      productId: "prod_life",
    });
    expect(parseCreemLifetimeOrder(event, "prod_other")).toBeNull();
    expect(
      parseCreemLifetimeOrder({ ...event, eventType: "subscription.paid" }, "prod_life")
    ).toBeNull();
  });

  it("verifies Creem signatures on the raw body", () => {
    const body = JSON.stringify({ eventType: "subscription.paid" });
    const signature = crypto.createHmac("sha256", "whsec_test").update(body).digest("hex");
    expect(verifyCreemSignature(body, signature, "whsec_test")).toBe(true);
    expect(verifyCreemSignature(body, signature.toUpperCase(), "whsec_test")).toBe(true);
    expect(verifyCreemSignature(`${body} `, signature, "whsec_test")).toBe(false);
    expect(verifyCreemSignature(body, null, "whsec_test")).toBe(false);
    expect(verifyCreemSignature(body, signature, "")).toBe(false);
  });
});
