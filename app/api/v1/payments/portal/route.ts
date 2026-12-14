import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { createPortalSession } from "@/src/lib/payments/provider";
import { getSubscriptionByUser } from "@/src/lib/payments/subscriptionStore";
import { isLifetimeSubscription } from "@/src/lib/payments/lifetimeStore";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const subscription = await getSubscriptionByUser(session.user.id);
    if (
      isLifetimeSubscription(subscription) &&
      !subscription?.legacyProviderSubscriptionId
    ) {
      return NextResponse.json(
        { error: "Founder Lifetime no tiene suscripción mensual que gestionar." },
        { status: 409 }
      );
    }
    const url = await createPortalSession(session.user.id);
    return NextResponse.json({ url });
  } catch (error) {
    console.error("[Payments] Portal error:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Failed to create portal session" },
      { status: 500 }
    );
  }
}
