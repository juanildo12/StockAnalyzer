import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import {
  freeQuotaDay,
  freeQuotaKey,
  matchAdvancedFreeQuota,
  FREE_QUOTA_TTL_SECONDS,
  matchFreeQuota,
  type FreeQuotaRule,
} from "@/src/lib/freeLimits";

// ─── Plan hierarchy: free(0) → pro(1) → elite(2) → enterprise(3) ───────────
const PLAN_HIERARCHY: Record<string, number> = {
  free: 0,
  pro: 1,
  elite: 2,
  enterprise: 3,
};

const TIER_RATE_LIMITS: Record<string, [number, string]> = {
  free:      [120, "60 s"],
  pro:       [120, "60 s"],
  elite:     [300, "60 s"],
  enterprise:[500, "60 s"],
};

let _redis: Redis | null = null;
function getRedis(): Redis | null {
  if (_redis) return _redis;
  try {
    if (process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN) {
      _redis = Redis.fromEnv();
    }
  } catch {}
  return _redis;
}

// ─── Route → minimum plan mapping ────────────────────────────────────────────
const PLAN_ROUTES: Record<string, string[]> = {
  pro: [
    "/api/v1/ai",
    "/api/v1/backtest",
    "/api/v1/signals",
    "/api/v1/morning-briefing",
    "/api/v1/screener",
    "/api/ai-coach",
    "/api/backtest",
    "/api/near-emas",
    "/api/portfolio-xray",
    "/api/screener/breakout",
    "/api/screener/classification",
    "/api/screener/classify",
    "/api/screener/detail",
    "/api/screener/rankings",
    "/api/screener/top-weekly",
    "/api/pro-signals",
    "/api/prospect-pick",
  ],
  elite: [
    "/api/v1/options",
    "/api/v1/options-chain",
    "/api/v1/options-screener",
    "/api/gamma-levels",
    "/api/gamma-screener",
    "/api/options",
    "/api/options-chain",
    "/api/options-screener",
    "/api/options-sim",
    "/api/screener/graham",
  ],
  enterprise: [
    "/api/v1/admin",
    "/api/admin",
  ],
};

function getRequiredPlan(pathname: string): string | null {
  let best: string | null = null;
  let bestLevel = -1;
  for (const [plan, routes] of Object.entries(PLAN_ROUTES)) {
    if (!routes.some((route) => pathname.startsWith(route))) continue;
    const level = PLAN_HIERARCHY[plan] ?? 0;
    if (level > bestLevel) {
      best = plan;
      bestLevel = level;
    }
  }
  return best;
}

function freeQuotaResponse(rule: FreeQuotaRule, used: number) {
  return NextResponse.json(
    {
      error: "Límite diario del plan Free alcanzado",
      code: "FREE_DAILY_LIMIT",
      message: `Alcanzaste el límite diario de ${rule.limit} ${rule.label} del plan Free. Actualiza a Pro para continuar.`,
      required: "pro",
      current: "free",
      limit: rule.limit,
      used,
      upgradeUrl: "/settings/billing",
    },
    {
      status: 429,
      headers: {
        "X-Free-Quota-Limit": String(rule.limit),
        "X-Free-Quota-Remaining": "0",
      },
    }
  );
}

function planGateResponse(plan: string, userPlan: string, anonymous: boolean) {
  if (anonymous) {
    return NextResponse.json(
      {
        error: "Authentication required",
        required: plan,
        upgradeUrl: "/settings/billing",
      },
      { status: 401 }
    );
  }
  return NextResponse.json(
    {
      error: "Subscription required",
      required: plan,
      current: userPlan,
      upgradeUrl: "/settings/billing",
      message: `This feature requires the ${plan.charAt(0).toUpperCase() + plan.slice(1)} plan or higher.`,
    },
    { status: 403 }
  );
}

/**
 * Lee el token de sesión.
 *
 * OJO: NextAuth v4 cifra el token de sesión (JWE de 5 partes), así que el
 * decode manual de un JWS NO funciona — devolvía siempre null y el
 * middleware trataba a todo el mundo como anónimo (401 en rutas no públicas
 * aunque el usuario estuviera logueado, y el gating por plan nunca se
 * aplicaba). Se usa `getToken` de next-auth/jwt, que descifra el JWE con
 * NEXTAUTH_SECRET y resuelve la cookie (incluida la fragmentada y el prefijo
 * __Secure- de producción).
 */
async function getTokenFromRequest(req: NextRequest): Promise<Record<string, any> | null> {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) return null;
  // Se prueban las dos variantes del nombre de cookie (http / https).
  for (const secureCookie of [true, false]) {
    try {
      const token = await getToken({ req, secret, secureCookie });
      if (token) return token as Record<string, any>;
    } catch {
      // sin token legible → se sigue como anónimo
    }
  }
  return null;
}

// ─── Middleware ───────────────────────────────────────────────────────────────
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Skip NextAuth internal routes entirely — let NextAuth handle its own flow
  if (pathname.startsWith("/api/auth")) {
    return NextResponse.next();
  }

  const token = await getTokenFromRequest(req);
  const userPlan = (token as any)?.plan || "free";
  const userLevel = PLAN_HIERARCHY[userPlan] ?? 0;

  // ─── Rate Limiting (plan-based) ──────────────────────────────────────────
  const ip = req.headers.get("x-forwarded-for") ?? "anonymous";
  const userId = token?.sub ?? ip;
  const [limit, window] = TIER_RATE_LIMITS[userPlan] || TIER_RATE_LIMITS.free;

  let rlLimit = limit;
  let remaining = limit;
  let reset = Math.floor(Date.now() / 1000) + 60;

  const redis = getRedis();
  if (redis) {
    try {
      const ratelimit = new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(limit, window as any),
        analytics: true,
        prefix: `breakoutfinder:ratelimit:${userId}`,
      });

      const rlResult = await ratelimit.limit(`rl_${userId}`);
      remaining = rlResult.remaining;
      reset = rlResult.reset;
      rlLimit = rlResult.limit;

      if (!rlResult.success) {
        return NextResponse.json(
          {
            error: "Rate limit exceeded",
            limit: rlLimit,
            remaining,
            reset: new Date(reset * 1000).toISOString(),
            upgradeHint: userPlan === "free" ? "Upgrade to Pro for 120 req/min" : undefined,
          },
          {
            status: 429,
            headers: {
              "X-RateLimit-Limit": rlLimit.toString(),
              "X-RateLimit-Remaining": remaining.toString(),
              "X-RateLimit-Reset": reset.toString(),
            },
          }
        );
      }
    } catch (err) {
      console.error("[Middleware] Rate limit error:", err);
    }
  } else {
    console.warn("[Middleware] Redis unavailable — rate limiting bypassed");
  }

  // ─── API Route Protection ────────────────────────────────────────────────
  const requiredPlan = getRequiredPlan(pathname);
  const freeAdvancedAccess =
    userPlan === "free" && !!requiredPlan && requiredPlan !== "enterprise";

  if (pathname.startsWith("/api/v1/")) {
    const isPublicV1 =
      pathname.startsWith("/api/v1/stock") ||
      pathname.startsWith("/api/v1/market") ||
      pathname.startsWith("/api/v1/score") ||
      pathname.startsWith("/api/v1/payments") ||
      pathname.startsWith("/api/v1/algo-alerts") ||
      pathname === "/api/v1/jobs";

    if (requiredPlan && userLevel < (PLAN_HIERARCHY[requiredPlan] || 0) && !freeAdvancedAccess) {
      return planGateResponse(requiredPlan, userPlan, !token);
    }

    if (!isPublicV1 && !token && !freeAdvancedAccess) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }
  }

  // ─── Legacy API routes that require auth ─────────────────────────────────
  if (pathname.startsWith("/api/") && !pathname.startsWith("/api/v1/")) {
    const publicLegacy =
      pathname.startsWith("/api/analytics") ||
      pathname.startsWith("/api/stock") ||
      pathname.startsWith("/api/signal") ||
      pathname.startsWith("/api/market") ||
      pathname === "/api/health" ||
      pathname.startsWith("/api/free-quota") ||
      pathname.startsWith("/api/search") ||
      pathname.startsWith("/api/calendar") ||
      pathname.startsWith("/api/catalysts") ||
      pathname.startsWith("/api/morning-briefing") ||
      pathname.startsWith("/api/screener") ||
      pathname.startsWith("/api/trade-picks") ||
      pathname.startsWith("/api/radar") ||
      pathname.startsWith("/api/scraper") ||
      pathname.startsWith("/api/historical-metrics") ||
      pathname.startsWith("/api/watchlist") ||
      pathname.startsWith("/api/put-call-ratio") ||
      pathname.startsWith("/api/market-pulse") ||
      pathname.startsWith("/api/weekly-summary") ||
      pathname.startsWith("/api/daily-summary") ||
      pathname.startsWith("/api/price-vs-eps") ||
      pathname.startsWith("/api/trade-journal") ||
      pathname.startsWith("/api/squeeze") ||
      pathname.startsWith("/api/gamma-levels") ||
      pathname.startsWith("/api/gamma-screener") ||
      pathname.startsWith("/api/options") ||
      pathname.startsWith("/api/options-chain") ||
      pathname.startsWith("/api/options-sim") ||
      pathname.startsWith("/api/options-screener") ||
      pathname.startsWith("/api/pro-signals") ||
      pathname.startsWith("/api/prospect-pick") ||
      pathname.startsWith("/api/ai-coach") ||
      pathname.startsWith("/api/backtest");

    if (!publicLegacy && !token && !freeAdvancedAccess) {
      return NextResponse.json(
        { error: "Authentication required" },
        { status: 401 }
      );
    }

    if (requiredPlan && userLevel < (PLAN_HIERARCHY[requiredPlan] || 0) && !freeAdvancedAccess) {
      return planGateResponse(requiredPlan, userPlan, !token);
    }
  }

  // ─── Free daily quotas ───────────────────────────────────────────────────
  let freeQuotaLimit: number | null = null;
  let freeQuotaRemaining: number | null = null;

  if (userLevel === 0) {
    const quota = matchFreeQuota(pathname)
      ?? matchAdvancedFreeQuota(pathname, req.nextUrl.searchParams);
    const isBatchStockFetch =
      quota?.bucket === "analysis" && req.nextUrl.searchParams.has("symbols");
    if (quota && !isBatchStockFetch) {
      freeQuotaLimit = quota.limit;
      if (redis) {
        try {
          const key = freeQuotaKey(userId, freeQuotaDay(), quota.bucket);
          const used = await redis.incr(key);
          if (used === 1) await redis.expire(key, FREE_QUOTA_TTL_SECONDS);
          freeQuotaRemaining = Math.max(0, quota.limit - used);
          if (used > quota.limit) return freeQuotaResponse(quota, used);
        } catch (err) {
          console.error("[Middleware] Free quota error:", err);
        }
      }
    }
  }

  // ─── Add headers ─────────────────────────────────────────────────────────
  const response = NextResponse.next();
  response.headers.set("X-RateLimit-Limit", rlLimit.toString());
  response.headers.set("X-RateLimit-Remaining", remaining.toString());
  response.headers.set("X-User-Plan", userPlan);
  if (freeQuotaLimit !== null) {
    response.headers.set("X-Free-Quota-Limit", String(freeQuotaLimit));
    response.headers.set("X-Free-Quota-Remaining", String(freeQuotaRemaining ?? 0));
  }

  return response;
}

export const config = {
  matcher: [
    "/api/:path*",
  ],
};
