import { NextResponse } from "next/server";
import { getLifetimeConfig } from "@/src/lib/payments/lifetime";
import { getLifetimeSeats } from "@/src/lib/payments/lifetimeStore";

export const dynamic = "force-dynamic";

export async function GET() {
  const config = getLifetimeConfig();
  const seats = await getLifetimeSeats();

  return NextResponse.json(
    {
      enabled: config.enabled,
      provider: config.provider,
      manual: config.manual,
      contactEmail: config.contactEmail,
      priceUsd: config.priceUsd,
      seatCap: config.seatCap,
      seats,
    },
    {
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}
