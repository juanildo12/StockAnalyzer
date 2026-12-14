import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/src/lib/prisma';
import { createResetToken, setResetToken } from '@/src/lib/auth/credentialStore';
import { allowAuthAttempt, clientIp } from '@/src/lib/auth/rateLimit';
import { passwordResetEmail, sendEmail } from '@/src/lib/auth/email';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function resolveOrigin(req: NextRequest): string {
  if (process.env.NEXTAUTH_URL) return process.env.NEXTAUTH_URL.replace(/\/$/, '');
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (host) {
    const proto = req.headers.get('x-forwarded-proto') || 'https';
    return `${proto}://${host}`;
  }
  return new URL(req.url).origin;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => ({}));
    const email = String(body.email || '').trim().toLowerCase();

    // Respuesta genérica siempre (no revelamos si el email existe).
    const generic = NextResponse.json({
      ok: true,
      message: 'Si ese email tiene cuenta, te enviamos un enlace para restablecer la contraseña.',
    });

    if (!EMAIL_RE.test(email)) return generic;

    const allowedIp = await allowAuthAttempt('forgot-ip', clientIp(req), 8, 60 * 15);
    const allowedEmail = await allowAuthAttempt('forgot-email', email, 3, 60 * 15);
    if (!allowedIp || !allowedEmail) {
      return NextResponse.json({ error: 'Demasiados intentos. Espera unos minutos.' }, { status: 429 });
    }

    const user = await prisma.users.findUnique({ where: { email } });
    if (!user) return generic;

    const token = createResetToken();
    await setResetToken(token, email);

    const origin = resolveOrigin(req);
    const resetUrl = `${origin}/?reset=${token}`;
    const content = passwordResetEmail(resetUrl);
    await sendEmail({ to: email, subject: content.subject, html: content.html, text: content.text });

    return generic;
  } catch (error: any) {
    console.error('[Auth] forgot error:', error);
    return NextResponse.json({ ok: true });
  }
}
