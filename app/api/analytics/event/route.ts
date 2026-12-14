import { NextRequest, NextResponse } from 'next/server';
import { isFunnelEvent } from '@/src/lib/analytics/funnel';
import { recordFunnelEvent } from '@/src/lib/analytics/server';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const event = body?.event;
  const visitorId = typeof body?.visitorId === 'string' ? body.visitorId.trim() : '';

  if (!isFunnelEvent(event)) {
    return NextResponse.json({ error: 'Evento inválido' }, { status: 400 });
  }
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(visitorId)) {
    return NextResponse.json({ error: 'Visitor ID inválido' }, { status: 400 });
  }

  const stored = await recordFunnelEvent(event, `v:${visitorId}`);
  return NextResponse.json({ ok: true, stored });
}
