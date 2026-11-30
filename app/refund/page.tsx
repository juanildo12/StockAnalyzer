import { colors as C, font as F, radius as R } from '@/src/utils/webTheme';

const s = {
  page: {
    minHeight: '100vh',
    background: C.bg,
    color: C.textPrimary,
    fontFamily: F.family,
    padding: '48px 20px 72px',
  },
  shell: { maxWidth: 880, margin: '0 auto' },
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
    padding: '22px 24px',
    marginBottom: 16,
    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.18)',
  },
  h2: { fontSize: F.sizeLg, fontWeight: 700, color: C.textPrimary, margin: '0 0 12px' },
  p: { fontSize: 'clamp(13px, 1.5vw, 15px)', color: C.textSecondary, lineHeight: 1.75, margin: '0 0 10px' },
  link: { color: C.accent, textDecoration: 'none', fontWeight: 600 },
  note: {
    marginTop: 24,
    padding: '16px 20px',
    borderRadius: R.md,
    background: C.warningBg,
    border: `1px solid ${C.warningBorder}`,
    color: C.textPrimary,
    fontSize: F.sizeMd,
    lineHeight: 1.7,
  },
};

export default function RefundPage() {
  return (
    <main style={s.page}>
      <div style={s.shell}>
        <nav style={s.nav} aria-label="Enlaces legales">
          <a href="/" style={s.link}>Inicio</a>
          <a href="/terms" style={s.link}>Términos</a>
          <a href="/privacy" style={s.link}>Privacidad</a>
          <a href="/contact" style={s.link}>Contacto</a>
        </nav>
        <span style={s.eyebrow}>Última actualización: noviembre de 2026</span>
        <h1 style={s.title}>Política de Reembolsos y Cancelación</h1>
        <p style={s.intro}>Condiciones claras para gestionar tu suscripción y solicitar un reembolso.</p>

        <section style={s.card}>
          <h2 style={s.h2}>Cancelación</h2>
          <p style={s.p}>Puedes cancelar tu suscripción en cualquier momento desde el portal de facturación de /settings/billing o desde el portal del proveedor de pagos.</p>
          <p style={s.p}>La cancelación evita nuevas renovaciones. Según las condiciones del proveedor, el acceso suele mantenerse hasta el final del periodo ya pagado.</p>
        </section>

        <section style={s.card}>
          <h2 style={s.h2}>Solicitudes de reembolso</h2>
          <p style={s.p}>Las solicitudes recibidas dentro de los 7 días posteriores al cargo se revisan caso por caso. No existe una garantía automática de reembolso.</p>
          <p style={s.p}>Podemos conceder reembolsos parciales correspondientes solo al periodo no utilizado, a nuestro criterio y sujeto a las normas del proveedor de pagos. El tiempo de servicio ya consumido no es reembolsable salvo obligación legal o decisión del proveedor.</p>
        </section>

        <section style={s.card}>
          <h2 style={s.h2}>Cómo solicitarlo</h2>
          <p style={s.p}>Escríbenos desde <a href="/contact" style={s.link}>/contact</a> e indica el correo asociado a tu cuenta y el identificador de pedido o suscripción.</p>
          <p style={s.p}>También puedes revisar y gestionar reembolsos directamente en el portal del proveedor de pagos utilizado para tu compra.</p>
        </section>

        <div style={s.note}>
          Prospector es una herramienta educativa. Consulta los <a href="/terms" style={s.link}>Términos de Uso</a> antes de contratar cualquier plan.
        </div>
      </div>
    </main>
  );
}
