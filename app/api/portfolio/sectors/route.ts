import { NextRequest, NextResponse } from 'next/server';
import YahooFinance from 'yahoo-finance2';
import { z } from 'zod';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { cacheGet, cacheSet, CACHE_TTL } from '@/src/lib/cache';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const yf = new YahooFinance({ suppressNotices: ['yahooSurvey', 'ripHistorical'] });
const SYMBOL_RE = /^[A-Z][A-Z0-9.\-]{0,9}$/;

const bodySchema = z.object({
  symbols: z.array(z.string().trim().transform((s) => s.toUpperCase()).refine((s) => SYMBOL_RE.test(s))).max(60),
});

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor++;
      results[index] = await fn(items[index]);
    }
  }));
  return results;
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: 'Invalid input' }, { status: 400 });

  const symbols = Array.from(new Set(parsed.data.symbols)).slice(0, 60);
  if (symbols.length === 0) return NextResponse.json({ sectors: {} });

  const cacheKey = `portfolio-sectors:v1:${symbols.join(',')}`;
  const cached = await cacheGet<Record<string, { sector: string; industry: string; name: string }>>(cacheKey);
  if (cached) return NextResponse.json({ sectors: cached, cached: true });

  const rows = await mapLimit(symbols, 6, async (symbol) => {
    try {
      const data: any = await yf.quoteSummary(symbol, { modules: ['price', 'assetProfile'] });
      return [symbol, {
        sector: data?.assetProfile?.sector || 'Unknown',
        industry: data?.assetProfile?.industry || 'Unknown',
        name: data?.price?.longName || data?.price?.shortName || symbol,
      }] as const;
    } catch {
      return [symbol, { sector: 'Unknown', industry: 'Unknown', name: symbol }] as const;
    }
  });

  const sectors = Object.fromEntries(rows);
  await cacheSet(cacheKey, sectors, CACHE_TTL.FUNDAMENTALS).catch(() => {});
  return NextResponse.json({ sectors });
}
