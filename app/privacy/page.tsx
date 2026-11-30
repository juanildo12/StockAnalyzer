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
  ul: { margin: '8px 0 0', paddingLeft: 20, color: C.textSecondary },
  li: { fontSize: 'clamp(13px, 1.5vw, 15px)', lineHeight: 1.75, marginBottom: 6 },
  link: { color: C.accent, textDecoration: 'none', fontWeight: 600 },
  note: {
    marginTop: 24,
    padding: '16px 20px',
    borderRadius: R.md,
    background: C.infoBg,
    border: `1px solid ${C.infoBorder}`,
    color: C.textPrimary,
    fontSize: F.sizeMd,
    lineHeight: 1.7,
  },
};

const sections: { title: string; paragraphs?: string[]; bullets?: string[] }[] = [
  {
    title: 'Qué datos recopilamos',
    paragraphs: [
      'Google OAuth: al iniciar sesión con Google recibimos tu nombre, correo electrónico y un identificador de cuenta para autenticarte.',
      'Preferencias y datos locales: el perfil de trading se guarda en tu navegador mediante localStorage y una cookie (trader-profile). Tu watchlist, portafolio y alertas también se conservan localmente.',
      'Uso y límites: procesamos datos técnicos y de uso necesarios para responder peticiones, aplicar límites según tu plan, medir el consumo y detectar abuso.',
      'Pagos: durante el checkout enviamos al proveedor de pagos tu correo electrónico, el plan elegido y las referencias de pedido o suscripción. Los datos de tarjeta se introducen en la plataforma del proveedor y no se almacenan en Prospector.',
    ],
  },
  {
    title: 'Para qué los usamos',
    paragraphs: ['Utilizamos estos datos para autenticar tu cuenta, mostrar tu configuración y análisis, hacer cumplir los límites del plan, gestionar suscripciones y pagos, y mantener la seguridad y fiabilidad del servicio.'],
  },
  {
    title: 'Proveedores que intervienen',
    paragraphs: ['Podemos compartir solo los datos necesarios con:'],
    bullets: [
      'Vercel: alojamiento, ejecución de la aplicación y analítica de uso.',
      'Google: autenticación mediante Google OAuth.',
      'Proveedor de pagos configurado para tu compra: gestión del checkout, portal de facturación y notificaciones de pago.',
      'Upstash / Redis: caché y limitación de tasas de peticiones.',
      'Proveedores de IA, incluido OpenRouter y el modelo seleccionado: únicamente cuando usas funciones de IA, con el contenido necesario para generar el análisis.',
    ],
  },
  {
    title: 'Venta de datos',
    paragraphs: ['No vendemos tus datos personales ni los compartimos con terceros con fines publicitarios.'],
  },
  {
    title: 'Conservación y eliminación',
    paragraphs: [
      'Conservamos los datos de cuenta y facturación mientras sea necesario para prestar el servicio, atender solicitudes y cumplir obligaciones legales o contables.',
      'Los datos guardados en tu navegador permanecen allí hasta que los borras. Puedes solicitar acceso, corrección o eliminación de tus datos desde /contact; algunos registros pueden conservarse si la ley lo exige o para prevenir fraude.',
    ],
  },
  {
    title: 'Cookies y almacenamiento local',
    paragraphs: [
      'Usamos una cookie de sesión para mantenerte autenticado, la cookie de perfil para recordar tu perfil de trading y localStorage para preferencias y datos como watchlist, portafolio y alertas.',
      'Puedes eliminarlas desde la configuración de tu navegador. Al hacerlo es posible que tengas que iniciar sesión de nuevo y que se pierda tu configuración local.',
    ],
  },
  {
    title: 'Contacto',
    paragraphs: ['Para cualquier consulta sobre privacidad o sobre tus datos, usa /contact.'],
  },
];

export default function PrivacyPage() {
  return (
    <main style={s.page}>
      <div style={s.shell}>
        <nav style={s.nav} aria-label="Enlaces legales">
          <a href="/" style={s.link}>Inicio</a>
          <a href="/terms" style={s.link}>Términos</a>
          <a href="/refund" style={s.link}>Reembolsos</a>
          <a href="/contact" style={s.link}>Contacto</a>
        </nav>
        <span style={s.eyebrow}>Última actualización: noviembre de 2026</span>
        <h1 style={s.title}>Política de Privacidad</h1>
        <p style={s.intro}>Explicamos qué información trata Prospector, con qué finalidad y con quién se comparte.</p>

        {sections.map((section) => (
          <section key={section.title} style={s.card}>
            <h2 style={s.h2}>{section.title}</h2>
            {section.paragraphs?.map((text) => <p key={text} style={s.p}>{text}</p>)}
            {section.bullets && (
              <ul style={s.ul}>
                {section.bullets.map((item) => <li key={item} style={s.li}>{item}</li>)}
              </ul>
            )}
          </section>
        ))}

        <div style={s.note}>
          Si necesitas ejercer tus derechos sobre tus datos, escríbenos desde{' '}
          <a href="/contact" style={s.link}>/contact</a>.
        </div>
      </div>
    </main>
  );
}
