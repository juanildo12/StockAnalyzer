import { afterEach, describe, expect, it, vi } from "vitest";

const originalEnv = { ...process.env };

afterEach(() => {
  vi.unstubAllGlobals();
  process.env = { ...originalEnv };
});

describe("Whop adapter", () => {
  it("creates a sandbox checkout configuration with plan metadata", async () => {
    process.env.WHOP_API_KEY = "whop_key";
    process.env.WHOP_ACCOUNT_ID = "biz_1";
    process.env.WHOP_PRO_VARIANT_ID = "plan_pro";
    process.env.WHOP_ENVIRONMENT = "sandbox";
    process.env.NEXT_PUBLIC_APP_URL = "https://app.test";
    process.env.CACHE_DISABLED = "1";

    vi.resetModules();
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ purchase_url: "https://whop.com/checkout/ch_1/" }),
      text: async () => "",
    });
    vi.stubGlobal("fetch", fetchMock);

    const { createWhopCheckoutSession } = await import("@/src/lib/payments/whop");
    const result = await createWhopCheckoutSession("user_1", "user@example.com", "pro");

    expect(result).toEqual({ url: "https://whop.com/checkout/ch_1/", testMode: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://sandbox-api.whop.com/api/v1/checkout_configurations");
    expect(options.method).toBe("POST");

    const headers = options.headers as Record<string, string>;
    expect(headers.Authorization).toBe("Bearer whop_key");
    expect(headers["Api-Version-Date"]).toBe("2026-11-25");
    expect(headers["Idempotency-Key"]).toBeTruthy();

    const body = JSON.parse(options.body as string);
    expect(body).toMatchObject({
      account_id: "biz_1",
      variant_id: "plan_pro",
      mode: "payment",
      redirect_url: "https://app.test/settings/billing?success=true&provider=whop",
      metadata: { app_user_id: "user_1", plan: "pro", email: "user@example.com" },
    });
  });
});
