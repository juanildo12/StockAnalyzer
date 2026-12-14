import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { hashPassword, isStrongEnoughPassword } from '@/src/lib/auth/password';
import { getPasswordHash, setPasswordHash } from '@/src/lib/auth/credentialStore';
import { allowAuthAttempt, clientIp } from '@/src/lib/auth/rateLimit';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const name = String(body.name || '').trim().slice(0, 80) || null;

    if (!EMAIL_RE.test(email)) {
      return NextResponse.json({ error: 'Introduce un email válido.' }, { status: 400 });
    }
    if (!isStrongEnoughPassword(password)) {
      return NextResponse.json({ error: 'La contraseña debe tener al menos 8 caracteres.' }, { status: 400 });
    }

    const allowed = await allowAuthAttempt('register', clientIp(req), 10, 60 * 10);
    if (!allowed) {
      return NextResponse.json({ error: 'Demasiados intentos. Espera unos minutos.' }, { status: 429 });
    }

    const existing = await prisma.users.findUnique({ where: { email } });
    if (existing) {
      const hasPassword = await getPasswordHash(email);
      return NextResponse.json(
        {
          error: hasPassword
            ? 'Ese email ya tiene cuenta. Inicia sesión o restablece la contraseña.'
            : 'Ese email ya tiene cuenta con Google. Entra con Google o restablece la contraseña.',
          code: 'email_taken',
        },
        { status: 409 },
      );
    }

    let user;
    try {
      user = await prisma.users.create({
        data: { email, name, emailVerified: new Date() },
      });
    } catch (error: any) {
      if (error?.code === 'P2002') {
        return NextResponse.json(
          { error: 'Ese email ya tiene cuenta. Inicia sesión o restablece la contraseña.', code: 'email_taken' },
          { status: 409 },
        );
      }
      throw error;
    }

    try {
      await prisma.subscriptions.create({
        data: { userId: user.id, plan: 'free', status: 'active' },
      });
    } catch {
      // Si ya existiera una suscripción, no bloqueamos el registro.
    }

    await setPasswordHash(email, hashPassword(password));

    return NextResponse.json({ ok: true, email });
  } catch (error: any) {
    console.error('[Auth] register error:', error);
    return NextResponse.json({ error: 'No pudimos crear la cuenta. Inténtalo de nuevo.' }, { status: 500 });
  }
}
