import { NextRequest, NextResponse } from "next/server";
import { runAllScreeners, computeBreakoutScores, computeMorningBriefing } from "@/src/lib/jobs/scannerWorker";
import { warmPopularStocks } from "@/src/lib/jobs/cacheWorker";
import { checkPriceAlerts, checkBreakoutAlerts } from "@/src/lib/notifications/alertEngine";
import { evaluatePendingSignals } from "@/src/lib/notifications/signalTracker";
import { detectTPHits } from "@/src/lib/shares/tpDetector";
import { prisma } from "@/src/lib/prisma";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

async function recordFailure(job: string, error: string) {
  if (!process.env.DATABASE_URL) return;
  try {
    await prisma.job_runs.create({
      data: { jobType: job, status: "failed", error },
    });
  } catch (err) {
    console.warn("[Jobs] Failed to record run:", err instanceof Error ? err.message : err);
  }
}

async function executeJob(job: string) {
  switch (job) {
    case "ping":
      return NextResponse.json({ success: true, job: "ping", at: new Date().toISOString() });
    case "screeners": {
      const result = await runAllScreeners();
      return NextResponse.json({ success: true, job: "screeners", result });
    }
    case "breakout": {
      const result = await computeBreakoutScores();
      return NextResponse.json({ success: true, job: "breakout", result });
    }
    case "briefing": {
      const result = await computeMorningBriefing();
      return NextResponse.json({ success: true, job: "briefing", result });
    }
    case "cache": {
      const result = await warmPopularStocks();
      return NextResponse.json({ success: true, job: "cache", result });
    }
    case "alerts": {
      const priceResult = await checkPriceAlerts();
      const breakoutResult = await checkBreakoutAlerts();
      return NextResponse.json({
        success: true,
        job: "alerts",
        result: { price: priceResult, breakout: breakoutResult },
      });
    }
    case "tp_hits": {
      const result = await detectTPHits();
      return NextResponse.json({ success: true, job: "tp_hits", result });
    }
    case "signals": {
      const result = await evaluatePendingSignals();
      return NextResponse.json({ success: true, job: "signals", result });
    }
    case "all":
    default: {
      const cacheResult = await warmPopularStocks();
      const screenersResult = await runAllScreeners();
      const breakoutResult = await computeBreakoutScores();
      const briefingResult = await computeMorningBriefing();
      const priceAlerts = await checkPriceAlerts();
      const breakoutAlerts = await checkBreakoutAlerts();
      const tpHits = await detectTPHits();
      const signalsResult = await evaluatePendingSignals();

      return NextResponse.json({
        success: true,
        job: "all",
        results: {
          cache: cacheResult,
          screeners: screenersResult,
          breakout: breakoutResult,
          briefing: briefingResult,
          alerts: { price: priceAlerts, breakout: breakoutAlerts },
          tpHits,
          signals: signalsResult,
        },
      });
    }
  }
}

export async function POST(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;

  const { getServerSession } = await import("next-auth");
  const { authOptions } = await import("@/app/api/auth/[...nextauth]/route");
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    // Authorized via cron secret
  } else {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const { searchParams } = new URL(req.url);
  const job = searchParams.get("job") || "all";

  try {
    return await executeJob(job);
  } catch (error) {
    console.error(`[Jobs] Error running ${job}:`, error);
    await recordFailure(job, error instanceof Error ? error.message : String(error));
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get("authorization");
  const cronSecret = process.env.CRON_SECRET;
  const isCron = !!cronSecret && authHeader === `Bearer ${cronSecret}`;

  if (isCron) {
    const job = req.nextUrl.searchParams.get("job") || "all";
    try {
      return await executeJob(job);
    } catch (error) {
      console.error(`[Jobs] Cron error running ${job}:`, error);
      await recordFailure(job, error instanceof Error ? error.message : String(error));
      return NextResponse.json(
        { success: false, error: error instanceof Error ? error.message : "Unknown error" },
        { status: 500 }
      );
    }
  }

  const { getServerSession } = await import("next-auth");
  const { authOptions } = await import("@/app/api/auth/[...nextauth]/route");
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ runs: [], note: "DATABASE_URL not configured" });
  }

  const runs = await prisma.job_runs.findMany({
    orderBy: { startedAt: "desc" },
    take: 20,
  });

  return NextResponse.json({ runs });
}
