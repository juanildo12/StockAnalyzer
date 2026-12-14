import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { hashPassword, isStrongEnoughPassword } from '@/src/lib/auth/password';
import { consumeResetToken, setPasswordHash } from '@/src/lib/auth/credentialStore';
import { allowAuthAttempt, clientIp } from '@/src/lib/auth/rateLimit';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const token = String(body.token || '').trim();
    const password = String(body.password || '');

    if (!/^[a-f0-9]{64}$/i.test(token)) {
      return NextResponse.json({ error: 'El enlace no es válido o ha caducado.' }, { status: 400 });
    }
    if (!isStrongEnoughPassword(password)) {
      return NextResponse.json({ error: 'La contraseña debe tener al menos 8 caracteres.' }, { status: 400 });
    }

    const allowed = await allowAuthAttempt('reset', clientIp(req), 10, 60 * 10);
    if (!allowed) {
      return NextResponse.json({ error: 'Demasiados intentos. Espera unos minutos.' }, { status: 429 });
    }

    const email = await consumeResetToken(token);
    if (!email) {
      return NextResponse.json({ error: 'El enlace no es válido o ha caducado.' }, { status: 400 });
    }

    const user = await prisma.users.findUnique({ where: { email } });
    if (!user) {
      return NextResponse.json({ error: 'El enlace no es válido o ha caducado.' }, { status: 400 });
    }

    await setPasswordHash(email, hashPassword(password));
    return NextResponse.json({ ok: true, email });
  } catch (error: any) {
    console.error('[Auth] reset error:', error);
    return NextResponse.json({ error: 'No pudimos cambiar la contraseña. Inténtalo de nuevo.' }, { status: 500 });
  }
}
