import { colors as C, font as F, radius as R } from '@/src/utils/webTheme';

const s = {
  page: {
    minHeight: '100vh',
    background: C.bg,
    color: C.textPrimary,
    fontFamily: F.family,
    padding: '48px 20px 72px',
  },
  shell: { maxWidth: 760, margin: '0 auto' },
  nav: { display: 'flex', flexWrap: 'wrap', gap: '8px 18px', marginBottom: 28 } as const,
  eyebrow: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: 8,
    padding: '6px 14px',
    borderRadius: R.full,
    background: C.accentGlow,
    border: `1px solid ${C.accentBorder}`,
    color: C.accentLight,
    fontSize: F.sizeSm,
    fontWeight: 600,
    letterSpacing: '0.6px',
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 'clamp(28px, 5vw, 42px)',
    fontWeight: 800,
    lineHeight: 1.15,
    letterSpacing: '-0.8px',
    margin: '18px 0 12px',
  },
  intro: { fontSize: 'clamp(14px, 2vw, 17px)', color: C.textSecondary, lineHeight: 1.7, margin: '0 0 30px' },
  card: {
    background: C.bgCard,
    border: `1px solid ${C.border}`,
    borderRadius: R.lg,
    padding: '24px',
    marginBottom: 16,
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.18)',
  },
  h2: { fontSize: F.sizeLg, fontWeight: 700, color: C.textPrimary, margin: '0 0 12px' },
  p: { fontSize: 'clamp(13px, 1.5vw, 15px)', color: C.textSecondary, lineHeight: 1.75, margin: '0 0 10px' },
  link: { color: C.accent, textDecoration: 'none', fontWeight: 600 },
  email: {
    display: 'inline-block',
    margin: '6px 0 16px',
    padding: '12px 18px',
    borderRadius: R.md,
    background: C.accentGlow,
    border: `1px solid ${C.accentBorder}`,
    color: C.accentLight,
    fontSize: 'clamp(15px, 2.5vw, 19px)',
    fontWeight: 700,
    textDecoration: 'none',
    wordBreak: 'break-all',
  } as const,
};

export default function ContactPage() {
  return (
    <main style={s.page}>
      <div style={s.shell}>
        <nav style={s.nav} aria-label="Enlaces legales">
          <a href="/" style={s.link}>Inicio</a>
          <a href="/terms" style={s.link}>Términos</a>
          <a href="/privacy" style={s.link}>Privacidad</a>
          <a href="/refund" style={s.link}>Reembolsos</a>
        </nav>
        <span style={s.eyebrow}>Contacto</span>
        <h1 style={s.title}>Escríbenos</h1>
        <p style={s.intro}>Para consultas sobre la cuenta, la facturación o estas políticas, usa el siguiente correo.</p>

        <section style={s.card}>
          <h2 style={s.h2}>Correo de contacto</h2>
          <a href="mailto:sales@prospector.com" style={s.email}>sales@prospector.com</a>
          <p style={s.p}>Incluye el correo asociado a tu cuenta y, si tu consulta es sobre un pago, el identificador de pedido o suscripción.</p>
        </section>

        <section style={s.card}>
          <h2 style={s.h2}>Gestión de suscripción</h2>
          <p style={s.p}>Puedes cambiar o cancelar tu plan desde <a href="/settings/billing" style={s.link}>/settings/billing</a>. Las solicitudes de reembolso se explican en la <a href="/refund" style={s.link}>Política de Reembolsos y Cancelación</a>.</p>
        </section>
      </div>
    </main>
  );
}
