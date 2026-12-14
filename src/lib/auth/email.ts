const FROM = process.env.EMAIL_FROM || 'Prospector <alerts@prospector.com>';

/** Envía un email transaccional vía Resend. Best-effort: nunca lanza. */
export async function sendEmail(input: {
  to: string;
  subject: string;
  html: string;
  text?: string;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn('[AuthEmail] RESEND_API_KEY no configurada, email omitido');
    return false;
  }
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: FROM,
        to: input.to,
        subject: input.subject,
        html: input.html,
        ...(input.text ? { text: input.text } : {}),
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      console.warn('[AuthEmail] Resend error', res.status, detail.slice(0, 160));
      return false;
    }
    return true;
  } catch (error) {
    console.warn('[AuthEmail] send failed:', error);
    return false;
  }
}

export function passwordResetEmail(resetUrl: string): { subject: string; html: string; text: string } {
  const subject = 'Restablece tu contraseña de Prospector';
  const text = `Pediste restablecer tu contraseña de Prospector. Abre este enlace (válido 30 min): ${resetUrl}\n\nSi no fuiste tú, ignora este email.`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; color: #111827;">
      <h1 style="font-size: 22px;">Restablece tu contraseña</h1>
      <p>Recibimos una solicitud para cambiar la contraseña de tu cuenta de Prospector.</p>
      <p style="margin: 24px 0;">
        <a href="${resetUrl}" style="background:#7c3aed;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:700;display:inline-block;">
          Crear nueva contraseña
        </a>
      </p>
      <p style="color:#6b7280;font-size:13px;">El enlace caduca en 30 minutos y solo puede usarse una vez. Si no lo pediste, ignora este mensaje.</p>
    </div>`;
  return { subject, html, text };
}
