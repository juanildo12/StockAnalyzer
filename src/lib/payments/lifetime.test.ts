import { describe, expect, it } from "vitest";
import {
  computeLifetimeSeats,
  getLifetimeConfig,
  parseLsLifetimeOrder,
  parseSeatCap,
  parseUsdPrice,
  resolveLifetimeProvider,
} from "@/src/lib/payments/lifetime";
import { resolvePlan } from "@/src/lib/plan";

describe("lifetime helpers", () => {
  it("parses price and seat cap safely", () => {
    expect(parseUsdPrice("399", 1)).toBe(399);
    expect(parseUsdPrice("nope", 399)).toBe(399);
    expect(parseUsdPrice(-10, 399)).toBe(399);
    expect(parseSeatCap("50", 100)).toBe(50);
    expect(parseSeatCap("0", 100)).toBe(0);
    expect(parseSeatCap("", 100)).toBe(100);
    expect(parseSeatCap(undefined, 100)).toBe(100);
    expect(parseSeatCap("nope", 100)).toBe(100);
  });

  it("computes remaining seats and sold out state", () => {
    expect(computeLifetimeSeats(100, 37)).toMatchObject({
      cap: 100,
      taken: 37,
      remaining: 63,
      soldOut: false,
    });
    expect(computeLifetimeSeats(100, 100)).toMatchObject({
      remaining: 0,
      soldOut: true,
    });
    expect(computeLifetimeSeats(0, 100)).toMatchObject({
      remaining: null,
      soldOut: false,
    });
  });

  it("reads config from env and stays disabled without a variant id", () => {
    expect(
      getLifetimeConfig({
        LEMONSQUEEZY_LIFETIME_VARIANT_ID: "v1",
        LIFETIME_PRICE_USD: "297",
        LIFETIME_SEAT_CAP: "40",
      })
    ).toMatchObject({
      enabled: true,
      variantId: "v1",
      priceUsd: 297,
      seatCap: 40,
    });
    expect(getLifetimeConfig({})).toMatchObject({ enabled: false, priceUsd: 399 });
  });

  it("selects the lifetime product for the configured provider", () => {
    expect(
      getLifetimeConfig({
        PAYMENT_PROVIDER: "creem",
        CREEM_LIFETIME_PRODUCT_ID: "prod_life_creem",
        LEMONSQUEEZY_LIFETIME_VARIANT_ID: "var_life_ls",
      })
    ).toMatchObject({
      enabled: true,
      provider: "creem",
      productId: "prod_life_creem",
      variantId: "var_life_ls",
    });
    expect(
      getLifetimeConfig({
        PAYMENT_PROVIDER: "polar",
        POLAR_LIFETIME_PRODUCT_ID: "pol_life",
      })
    ).toMatchObject({ enabled: true, provider: "polar", productId: "pol_life" });
    expect(
      getLifetimeConfig({
        PAYMENT_PROVIDER: "creem",
        POLAR_LIFETIME_PRODUCT_ID: "pol_life",
      })
    ).toMatchObject({ enabled: false, provider: "creem", productId: "" });
  });

  it("infers the provider when PAYMENT_PROVIDER is not set", () => {
    expect(resolveLifetimeProvider({})).toBe("lemonsqueezy");
    expect(resolveLifetimeProvider({ CREEM_LIFETIME_PRODUCT_ID: "c" })).toBe("creem");
    expect(resolveLifetimeProvider({ POLAR_LIFETIME_PRODUCT_ID: "p" })).toBe("polar");
    expect(resolveLifetimeProvider({ PAYMENT_PROVIDER: "whop" })).toBe("none");
  });

  it("configures the manual PayPal flow", () => {
    expect(
      getLifetimeConfig({
        PAYMENT_PROVIDER: "paypal",
        LIFETIME_PAYMENT_URL: "https://paypal.me/prospector/399",
        LIFETIME_CONTACT_EMAIL: "hola@prospector.com",
      })
    ).toMatchObject({
      enabled: true,
      provider: "manual",
      manual: true,
      productId: "",
      paymentUrl: "https://paypal.me/prospector/399",
      contactEmail: "hola@prospector.com",
    });
    expect(
      getLifetimeConfig({ LIFETIME_PAYMENT_URL: "https://paypal.me/prospector/399" })
    ).toMatchObject({ enabled: true, provider: "manual", manual: true });
    expect(
      getLifetimeConfig({ PAYMENT_PROVIDER: "paypal" })
    ).toMatchObject({ enabled: false, provider: "manual", manual: true });
  });

  it("recognizes a matching LemonSqueezy lifetime order", () => {
    const event = {
      data: {
        id: "order_1",
        attributes: {
          user_email: "Buyer@Example.com",
          product_id: "prod_1",
          first_order_item: { variant_id: "var_life" },
          custom_data: { userId: "user_1", plan: "lifetime" },
        },
      },
    };
    expect(parseLsLifetimeOrder(event, "var_life")).toMatchObject({
      userId: "user_1",
      email: "buyer@example.com",
      orderId: "order_1",
      productId: "prod_1",
      variantId: "var_life",
    });
  });

  it("ignores orders for a different variant or missing variant", () => {
    const event = {
      data: {
        id: "order_1",
        attributes: {
          first_order_item: { variant_id: "var_pro" },
          custom_data: { userId: "user_1" },
        },
      },
    };
    expect(parseLsLifetimeOrder(event, "var_life")).toBeNull();
    expect(parseLsLifetimeOrder(event, "")).toBeNull();
  });

  it("keeps lifetime access resolved as Elite", () => {
    const info = resolvePlan({ plan: "elite", status: "lifetime", currentPeriodEnd: null });
    expect(info.plan).toBe("elite");
    expect(info.expired).toBe(false);
    expect(info.isTrial).toBe(false);
  });
});
