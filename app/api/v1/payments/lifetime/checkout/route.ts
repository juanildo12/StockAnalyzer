import { NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/app/api/auth/[...nextauth]/route";
import { isAdminEmail } from "@/src/lib/admin";
import { PLAN_RANK } from "@/src/lib/navigation/profiles";
import { getLifetimeConfig } from "@/src/lib/payments/lifetime";
import {
  getLifetimeSeats,
  isLifetimeSubscription,
} from "@/src/lib/payments/lifetimeStore";
import { createLifetimeCheckoutSession } from "@/src/lib/payments/provider";
import { getSubscriptionByUser } from "@/src/lib/payments/subscriptionStore";
import { resolvePlan } from "@/src/lib/plan";

export const dynamic = "force-dynamic";

export async function POST() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id || !session?.user?.email) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  if (isAdminEmail(session.user.email)) {
    return NextResponse.json(
      {
        error: "Tu cuenta ya tiene acceso total a la app.",
        code: "ALREADY_ACTIVE",
        plan: "enterprise",
      },
      { status: 409 }
    );
  }

  const config = getLifetimeConfig();
  if (!config.enabled) {
    return NextResponse.json(
      {
        error: "El Founder Lifetime aún no está abierto.",
        code: "NOT_CONFIGURED",
      },
      { status: 503 }
    );
  }

  const existing = await getSubscriptionByUser(session.user.id);
  if (isLifetimeSubscription(existing)) {
    return NextResponse.json(
      {
        error: "Ya tienes acceso Lifetime.",
        code: "ALREADY_LIFETIME",
        plan: "elite",
      },
      { status: 409 }
    );
  }

  const resolved = resolvePlan(existing ?? null);
  const currentRank = PLAN_RANK[resolved.plan] ?? 0;
  if (!resolved.expired && currentRank >= (PLAN_RANK.elite ?? 0)) {
    return NextResponse.json(
      {
        error: `Tu plan ${resolved.plan} ya incluye todo Elite.`,
        code: "ALREADY_ACTIVE",
        plan: resolved.plan,
      },
      { status: 409 }
    );
  }

  const seats = await getLifetimeSeats();
  if (seats.soldOut) {
    return NextResponse.json(
      {
        error: "El cupo de Founder Lifetime está agotado.",
        code: "SOLD_OUT",
        seats,
      },
      { status: 409 }
    );
  }

  if (config.manual) {
    return NextResponse.json({
      url: config.paymentUrl,
      mode: "manual",
      manual: true,
      contactEmail: config.contactEmail,
      seats,
      currentPlan: resolved.plan,
      note: `Paga con PayPal y envía el comprobante a ${config.contactEmail} indicando tu cuenta (${session.user.email}). Activaremos el acceso manualmente.`,
    });
  }

  try {
    const checkout = await createLifetimeCheckoutSession(
      session.user.id,
      session.user.email
    );

    return NextResponse.json({
      url: checkout.url,
      mode: checkout.testMode ? "test" : "live",
      seats,
      currentPlan: resolved.plan,
      note:
        currentRank > 0
          ? "Tu suscripción mensual actual no se cancela automáticamente; cancélala desde el portal para no pagar dos veces."
          : undefined,
    });
  } catch (error) {
    console.error("[Lifetime] Checkout error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "No se pudo crear el checkout Lifetime.",
      },
      { status: 500 }
    );
  }
}
