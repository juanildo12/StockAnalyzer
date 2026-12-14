import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/app/api/auth/[...nextauth]/route';
import { isAdminSession } from '@/src/lib/admin';
import { getFunnelSnapshot } from '@/src/lib/analytics/server';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const session = await getServerSession(authOptions);
  if (!isAdminSession(session?.user?.email ?? null, (session?.user as any)?.plan ?? null)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
  }

  const rawDays = Number(request.nextUrl.searchParams.get('days') || 7);
  const snapshot = await getFunnelSnapshot(Number.isFinite(rawDays) ? rawDays : 7);
  return NextResponse.json(snapshot);
}
