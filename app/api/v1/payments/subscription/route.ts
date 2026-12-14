import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { resolvePlan } from "@/src/lib/plan";
import { isAdminEmail } from "@/src/lib/admin";
import { getPaymentProvider, PLANS, PlanTier } from "@/src/lib/payments/provider";
import { getSubscriptionByUser, saveSubscription } from "@/src/lib/payments/subscriptionStore";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const provider = getPaymentProvider();
  const fullAccess = isAdminEmail(session.user.email);
  if (fullAccess) {
    return NextResponse.json({
      plan: "enterprise",
      planName: PLANS.enterprise.name,
      price: PLANS.enterprise.price,
      features: PLANS.enterprise.features,
      status: "active",
      isTrial: false,
      isLifetime: false,
      canManageBilling: false,
      trialEndsAt: null,
      trialDaysLeft: null,
      currentPeriodEnd: null,
      fullAccess: true,
      provider,
    });
  }

  const subscription = await getSubscriptionByUser(session.user.id);
  const info = resolvePlan(subscription ?? null);

  if (subscription && info.expired) {
    await saveSubscription({
      ...subscription,
      plan: 'free',
      status: info.status === 'canceling' ? 'canceled' : info.status === 'expired' ? 'expired' : 'expired_trial',
      updatedAt: new Date(),
    });
  }

  const plan = (info.plan as PlanTier) || "free";
  const planConfig = PLANS[plan];

  return NextResponse.json({
    plan: plan,
    planName: planConfig.name,
    price: planConfig.price,
    features: planConfig.features,
    status: info.status,
    isTrial: info.isTrial,
    isLifetime: info.status === "lifetime",
    canManageBilling: !!subscription?.legacyProviderSubscriptionId,
    trialEndsAt: info.trialEndsAt,
    trialDaysLeft: info.trialDaysLeft,
    currentPeriodEnd: subscription?.currentPeriodEnd,
    fullAccess: false,
    provider,
  });
}
