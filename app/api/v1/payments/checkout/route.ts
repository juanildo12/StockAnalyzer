import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { createCheckoutSession, PlanTier } from "@/src/lib/payments/provider";
import { getSubscriptionByUser } from "@/src/lib/payments/subscriptionStore";
import { resolvePlan } from "@/src/lib/plan";
import { isAdminEmail } from "@/src/lib/admin";
import { PLAN_RANK } from "@/src/lib/navigation/profiles";
import { z } from "zod";

export const dynamic = "force-dynamic";

const checkoutSchema = z.object({
  plan: z.enum(["pro", "elite", "enterprise"]),
});

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !session?.user?.email) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const { plan } = checkoutSchema.parse(body);

    if (isAdminEmail(session.user.email)) {
      return NextResponse.json(
        { error: "Tu cuenta ya tiene acceso total a la app.", code: "ALREADY_ACTIVE", plan: "enterprise" },
        { status: 409 }
      );
    }

    const subscription = await getSubscriptionByUser(session.user.id);
    const resolved = resolvePlan(subscription ?? null);
    if (
      !resolved.expired &&
      (PLAN_RANK[resolved.plan] ?? 0) >= (PLAN_RANK[plan] ?? 0)
    ) {
      return NextResponse.json(
        { error: `Tu plan ${resolved.plan} ya está activo.`, code: "ALREADY_ACTIVE", plan: resolved.plan },
        { status: 409 }
      );
    }

    const checkout = await createCheckoutSession(
      session.user.id,
      session.user.email,
      plan as PlanTier
    );

    return NextResponse.json({
      url: checkout.url,
      mode: checkout.testMode ? "test" : "live",
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: "Invalid request", details: error.issues }, { status: 400 });
    }
    console.error("[Payments] Checkout error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create checkout session" },
      { status: 500 }
    );
  }
}
