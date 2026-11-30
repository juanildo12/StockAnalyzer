import { colors as C, font as F, radius as R } from '@/src/utils/webTheme';

const links = [
  { href: '/terms', label: 'Términos' },
  { href: '/privacy', label: 'Privacidad' },
  { href: '/refund', label: 'Reembolsos' },
  { href: '/contact', label: 'Contacto' },
];

export default function SiteFooter() {
  return (
    <footer style={{
      width: '100%',
      background: C.bgCard,
      borderTop: `1px solid ${C.border}`,
      color: C.textMuted,
      fontFamily: F.family,
      padding: '18px 20px',
    }}>
      <div style={{
        maxWidth: 1120,
        margin: '0 auto',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '10px 20px',
      }}>
        <span style={{ fontSize: F.sizeSm, lineHeight: 1.6 }}>
          Prospector es una herramienta educativa; no ofrece consejos de inversión ni garantiza resultados.
        </span>
        <nav style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }} aria-label="Enlaces legales">
          {links.map((link) => (
            <a key={link.href} href={link.href} style={{
              color: C.textSecondary,
              fontSize: F.sizeSm,
              textDecoration: 'none',
              borderRadius: R.sm,
            }}>
              {link.label}
            </a>
          ))}
        </nav>
      </div>
    </footer>
  );
}
