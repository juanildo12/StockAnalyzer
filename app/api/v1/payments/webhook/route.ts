import { NextRequest, NextResponse } from "next/server";
import { verifyWebhookSignature, handleWebhook } from "@/src/lib/payments/provider";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const body = await req.text();
  const standardHeaders = {
    id: req.headers.get("webhook-id"),
    timestamp: req.headers.get("webhook-timestamp"),
    signature: req.headers.get("webhook-signature"),
  };
  const signatures = {
    whop: standardHeaders,
    polar: standardHeaders,
    creem: req.headers.get("creem-signature"),
    lemonsqueezy: req.headers.get("x-signature"),
  };

  if (!verifyWebhookSignature(body, signatures)) {
    console.error("[Payments Webhook] Invalid signature");
    return NextResponse.json({ error: "Invalid signature" }, { status: 400 });
  }

  let event: any;
  try {
    event = JSON.parse(body);
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    await handleWebhook(event, standardHeaders);
    return NextResponse.json({ received: true });
  } catch (error) {
    console.error("[Payments Webhook] Error handling event:", error);
    return NextResponse.json({ error: "Webhook handler failed" }, { status: 500 });
  }
}
