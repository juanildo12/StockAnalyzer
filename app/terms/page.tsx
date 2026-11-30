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
    background: C.warningBg,
    border: `1px solid ${C.warningBorder}`,
    color: C.textPrimary,
    fontSize: F.sizeMd,
    lineHeight: 1.7,
  },
};

const sections: { title: string; paragraphs?: string[]; bullets?: string[] }[] = [
  {
    title: 'Naturaleza del servicio',
    paragraphs: [
      'Prospector es un software educativo e informativo que presenta análisis, señales, indicadores y simulaciones de mercados financieros. No es un asesor de inversión, un gestor de cartera ni un bróker, y no ejecuta operaciones.',
      'Nada de lo que muestra constituye asesoramiento financiero, de inversión, fiscal o legal, ni una recomendación personalizada para tu situación. No garantizamos rendimientos, aciertos, precisión de los datos ni resultados de trading.',
      'Operar implica riesgo, incluida la posible pérdida total del capital. Tú evaluas la información, decides si operas y asumes las consecuencias de tus decisiones.',
    ],
  },
  {
    title: 'Elegibilidad y cuenta',
    paragraphs: [
      'Debes ser mayor de edad en tu jurisdicción, tener capacidad legal para contratar y no estar impedido por la legislación aplicable. El servicio no está dirigido a menores de edad.',
      'Eres responsable de la exactitud de tus datos, de mantener la seguridad de tus credenciales y de las actividades realizadas desde tu cuenta. No compartas tu cuenta salvo autorización expresa.',
    ],
  },
  {
    title: 'Planes gratuitos y de pago',
    paragraphs: [
      'El plan Free tiene límites de uso, por ejemplo en puntuaciones diarias, alertas, espacios de seguimiento y tasa de API. Podemos ajustar esos límites para mantener la disponibilidad del servicio.',
      'Los planes Pro, Elite y Enterprise ofrecen funciones adicionales según lo descrito en /settings/billing. El acceso a cada función depende del plan activo y de la disponibilidad del servicio.',
    ],
  },
  {
    title: 'Facturación, renovación y cancelación',
    paragraphs: [
      'Los pagos se realizan a través del proveedor de pagos indicado durante el checkout. Antes de confirmar la compra se muestran el precio, el periodo, los impuestos aplicables y las condiciones de renovación.',
      'Las suscripciones se renuevan automáticamente salvo cancelación previa. Puedes cancelar en cualquier momento desde el portal de facturación accesible en /settings/billing o desde el portal del proveedor de pagos.',
      'La cancelación surte efecto según las condiciones del proveedor y, normalmente, mantiene el acceso hasta el final del periodo ya pagado. Los datos de tarjeta se gestionan en la plataforma del proveedor; Prospector no los almacena.',
    ],
  },
  {
    title: 'Uso aceptable',
    paragraphs: ['No utilices Prospector para:'],
    bullets: [
      'Eludir límites de plan, controles de acceso o mecanismos de tarifas.',
      'Realizar automatizaciones, extracción masiva o peticiones que degraden el servicio.',
      'Revender, redistribuir o explotar comercialmente el servicio sin autorización.',
      'Ingeniería inversa, modificación del software o interferencia con su funcionamiento.',
      'Actividades ilícitas, fraudulentas o que infrinjan derechos de terceros.',
    ],
  },
  {
    title: 'Propiedad intelectual',
    paragraphs: [
      'El software, el diseño, las marcas y los contenidos propios de Prospector pertenecen a Prospector o a sus licenciantes. Se te concede un derecho de uso personal, no exclusivo y no transferible mientras cumplas estas condiciones.',
      'Los datos de mercado, noticias y otros contenidos de terceros pueden estar sujetos a licencias propias. Conservas la titularidad de los datos que introduces, sin que ello te otorgue derechos sobre el servicio.',
    ],
  },
  {
    title: 'Disposición de terceros y herramientas de IA',
    paragraphs: [
      'Los precios, noticias, fundamentales y demás datos pueden proceder de fuentes externas, estar retrasados o contener errores. Las funciones de IA pueden generar interpretaciones incorrectas o incompletas.',
      'Contrasta cualquier información antes de tomar decisiones y no dependas de Prospector como única fuente para operar.',
    ],
  },
  {
    title: 'Descargo de responsabilidad',
    paragraphs: [
      'El servicio se ofrece «tal cual» y «según su disponibilidad». No prometemos funcionamiento ininterrumpido, ausencia de errores ni que las señales se ajusten a tus objetivos.',
      'Las pruebas, simulaciones y backtests son ejercicios históricos: el rendimiento pasado no predice resultados futuros.',
    ],
  },
  {
    title: 'Limitación de responsabilidad',
    paragraphs: [
      'En la medida permitida por ley, Prospector no responde por daños indirectos, pérdida de beneficios ni pérdidas económicas derivadas del uso de la información o de decisiones de trading.',
      'Nada de lo aquí indicado limita responsabilidades que no puedan excluirse conforme a la legislación aplicable.',
    ],
  },
  {
    title: 'Cambios en estas condiciones',
    paragraphs: [
      'Podemos actualizar estos Términos para reflejar cambios legales, técnicos o de producto. Publicaremos la versión vigente en esta página con su fecha de actualización.',
      'El uso continuado del servicio después de una actualización implica la aceptación de las nuevas condiciones.',
    ],
  },
];

export default function TermsPage() {
  return (
    <main style={s.page}>
      <div style={s.shell}>
        <nav style={s.nav} aria-label="Enlaces legales">
          <a href="/" style={s.link}>Inicio</a>
          <a href="/privacy" style={s.link}>Privacidad</a>
          <a href="/refund" style={s.link}>Reembolsos</a>
          <a href="/contact" style={s.link}>Contacto</a>
        </nav>
        <span style={s.eyebrow}>Última actualización: noviembre de 2026</span>
        <h1 style={s.title}>Términos de Uso</h1>
        <p style={s.intro}>Estas condiciones regulan el acceso y uso de Prospector. Al utilizar la plataforma aceptas este documento.</p>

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
          ¿Tienes alguna duda sobre estos Términos? Escríbenos desde{' '}
          <a href="/contact" style={s.link}>/contact</a>.
        </div>
      </div>
    </main>
  );
}
