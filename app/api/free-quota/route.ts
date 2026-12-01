import { NextRequest, NextResponse } from 'next/server';
import { readFreeQuota } from '@/src/lib/freeQuotaServer';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const snapshot = await readFreeQuota(req);
  return NextResponse.json(snapshot, {
    headers: { 'Cache-Control': 'no-store' },
  });
}
