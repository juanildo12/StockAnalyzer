import crypto from "crypto";
import { describe, expect, it } from "vitest";
import { getPaymentProvider, verifyWebhookSignature } from "@/src/lib/payments/provider";

describe("provider webhook signature routing", () => {
  it("still verifies LemonSqueezy when Polar headers are absent", () => {
    const secret = "ls-test-secret";
    process.env.LEMONSQUEEZY_WEBHOOK_SECRET = secret;
    const body = JSON.stringify({ meta: { event_name: "subscription_updated" } });
    const signature = crypto.createHmac("sha256", secret).update(body).digest("hex");

    expect(
      verifyWebhookSignature(body, {
        polar: { id: null, timestamp: null, signature: null },
        lemonsqueezy: signature,
      })
    ).toBe(true);
  });

  it("verifies Whop Standard Webhooks signatures through the shared route", () => {
    const secret = "ws_provider_secret";
    const previous = process.env.WHOP_WEBHOOK_SECRET;
    process.env.WHOP_WEBHOOK_SECRET = secret;
    try {
      const body = JSON.stringify({ type: "membership.updated" });
      const id = "msg_1";
      const timestamp = String(Math.floor(Date.now() / 1000));
      const signature = `v1,${crypto
        .createHmac("sha256", secret)
        .update(`${id}.${timestamp}.${body}`)
        .digest("base64")}`;

      expect(
        verifyWebhookSignature(body, {
          whop: { id, timestamp, signature },
        })
      ).toBe(true);
      expect(
        verifyWebhookSignature(`${body} `, {
          whop: { id, timestamp, signature },
        })
      ).toBe(false);
    } finally {
      if (previous == null) delete process.env.WHOP_WEBHOOK_SECRET;
      else process.env.WHOP_WEBHOOK_SECRET = previous;
    }
  });
});

describe("payment provider selection", () => {
  it("selects Whop when configured", () => {
    const previousProvider = process.env.PAYMENT_PROVIDER;
    process.env.PAYMENT_PROVIDER = "whop";
    try {
      expect(getPaymentProvider()).toBe("whop");
    } finally {
      if (previousProvider == null) delete process.env.PAYMENT_PROVIDER;
      else process.env.PAYMENT_PROVIDER = previousProvider;
    }
  });
});
