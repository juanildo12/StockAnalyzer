'use client';

import { useEffect, useMemo, useState } from 'react';
import { signIn } from 'next-auth/react';
import { colors as C, radius as R, font as F, spacing as S, shadow } from '@/src/utils/webTheme';
import { trackSignupStart, trackSignupError } from '@/src/lib/analytics/client';

export type AuthMode = 'signup' | 'login' | 'reset';

export interface AuthModalProps {
  open: boolean;
  initialMode?: AuthMode;
  resetToken?: string | null;
  callbackUrl?: string;
  onClose: () => void;
}

const BENEFITS = [
  '5 análisis completos al día gratis',
  'Briefing matutino y trade picks',
  'Watchlist, alertas y AI Coach',
];

export default function AuthModal({ open, initialMode = 'signup', resetToken, callbackUrl = '/', onClose }: AuthModalProps) {
  const hasReset = Boolean(resetToken);
  const [mode, setMode] = useState<AuthMode>(hasReset ? 'reset' : initialMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setMode(hasReset ? 'reset' : initialMode);
    setBusy(false);
    setError(null);
    setInfo(null);
    setPassword('');
    setConfirm('');
  }, [open, initialMode, hasReset]);

  const title = useMemo(() => {
    if (mode === 'reset') return 'Nueva contraseña';
    if (mode === 'login') return 'Entrar en Prospector';
    return 'Crea tu cuenta gratis';
  }, [mode]);

  if (!open) return null;

  const finish = () => {
    window.location.assign(callbackUrl || '/');
  };

  const withGoogle = () => {
    trackSignupStart('google');
    setBusy(true);
    void signIn('google', { callbackUrl });
  };

  const submitSignup = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError('Completa email y contraseña.');
      return;
    }
    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    setBusy(true);
    trackSignupStart('email');
    try {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'No pudimos crear la cuenta.');
        setBusy(false);
        return;
      }
      const result = await signIn('credentials', { email, password, redirect: false });
      if (result?.ok) {
        finish();
        return;
      }
      setInfo('Cuenta creada. Entra con tu nueva contraseña.');
      setMode('login');
      trackSignupError('post_register_signin', 'email');
    } catch {
      setError('No pudimos crear la cuenta. Revisa tu conexión.');
    }
    setBusy(false);
  };

  const submitLogin = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError('Completa email y contraseña.');
      return;
    }
    setBusy(true);
    try {
      const result = await signIn('credentials', { email, password, redirect: false });
      if (result?.ok) {
        finish();
        return;
      }
      trackSignupError(result?.error || 'credentials', 'email');
      setError('Email o contraseña incorrectos.');
    } catch {
      setError('No pudimos entrar. Revisa tu conexión.');
    }
    setBusy(false);
  };

  const submitReset = async () => {
    setError(null);
    if (!resetToken) {
      setError('El enlace no es válido o ha caducado.');
      return;
    }
    if (password.length < 8) {
      setError('La contraseña debe tener al menos 8 caracteres.');
      return;
    }
    if (password !== confirm) {
      setError('Las contraseñas no coinciden.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/reset', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: resetToken, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'No pudimos cambiar la contraseña.');
        setBusy(false);
        return;
      }
      setEmail(String(data?.email || email));
      setPassword('');
      setConfirm('');
      setInfo('Contraseña actualizada. Ya puedes iniciar sesión.');
      setMode('login');
    } catch {
      setError('No pudimos cambiar la contraseña. Revisa tu conexión.');
    }
    setBusy(false);
  };

  const forgot = async () => {
    setError(null);
    if (!email.trim()) {
      setError('Escribe tu email para enviarte el enlace.');
      return;
    }
    setBusy(true);
    try {
      const res = await fetch('/api/auth/forgot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || 'No pudimos enviar el email.');
      } else {
        setInfo(data?.message || 'Si ese email tiene cuenta, te enviamos un enlace.');
      }
    } catch {
      setError('No pudimos enviar el email. Revisa tu conexión.');
    }
    setBusy(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}
      style={{
        position: 'fixed', inset: 0, zIndex: 200,
        background: 'rgba(2,6,23,0.72)', backdropFilter: 'blur(4px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 16, fontFamily: F.family,
      }}
    >
      <div
        style={{
          width: 'min(420px, 100%)', maxHeight: '92vh', overflowY: 'auto',
          background: C.bgCard, border: `1px solid ${C.border}`, borderRadius: R.xl,
          boxShadow: shadow.xl, padding: 24, position: 'relative',
        }}
      >
        <button
          onClick={onClose}
          aria-label="Cerrar"
          style={{ position: 'absolute', top: 14, right: 14, border: 'none', background: 'transparent', color: C.textMuted, cursor: 'pointer', fontSize: 18 }}
        >
          ✕
        </button>

        <div style={{ fontSize: F.sizeXs, fontWeight: 800, letterSpacing: '0.1em', textTransform: 'uppercase', color: C.accentLight }}>
          Prospector
        </div>
        <h2 style={{ margin: '6px 0 4px', fontSize: F.sizeXxl, color: C.textPrimary, letterSpacing: '-0.02em' }}>{title}</h2>

        {mode !== 'reset' && (
          <p style={{ margin: '0 0 16px', fontSize: F.sizeSm, color: C.textSecondary, lineHeight: 1.6 }}>
            {mode === 'login' ? 'Entra para continuar donde lo dejaste.' : 'Gratis, sin tarjeta. En 30 segundos.'}
          </p>
        )}

        {mode === 'signup' && (
          <div style={{ display: 'grid', gap: 6, marginBottom: 14 }}>
            {BENEFITS.map((b) => (
              <div key={b} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: F.sizeSm, color: C.textSecondary }}>
                <span aria-hidden style={{ color: C.positive, fontWeight: 900 }}>✓</span>{b}
              </div>
            ))}
          </div>
        )}

        {mode !== 'reset' && (
          <>
            <button
              type="button"
              onClick={withGoogle}
              disabled={busy}
              style={{
                width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
                padding: '12px 16px', borderRadius: R.md, border: `1px solid ${C.border}`,
                background: '#fff', color: '#111827', fontWeight: 700, fontSize: F.sizeBase,
                cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.7 : 1,
              }}
            >
              <GoogleIcon /> Continuar con Google
            </button>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '16px 0', color: C.textMuted, fontSize: F.sizeXs }}>
              <span style={{ flex: 1, height: 1, background: C.border }} />o con tu email<span style={{ flex: 1, height: 1, background: C.border }} />
            </div>
          </>
        )}

        <div style={{ display: 'grid', gap: 10 }}>
          {mode === 'signup' && (
            <Field label="Nombre (opcional)">
              <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" style={inp} placeholder="Tu nombre" />
            </Field>
          )}

          {mode !== 'reset' && (
            <Field label="Email">
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                inputMode="email"
                style={inp}
                placeholder="tu@email.com"
              />
            </Field>
          )}

          {mode !== 'login' && (
            <Field label={mode === 'reset' ? 'Nueva contraseña' : 'Contraseña'}>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === 'reset' ? 'new-password' : 'new-password'}
                style={inp}
                placeholder="Mínimo 8 caracteres"
              />
            </Field>
          )}

          {mode !== 'signup' && mode !== 'reset' && (
            <Field label="Contraseña">
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                style={inp}
                placeholder="Tu contraseña"
              />
            </Field>
          )}

          {mode === 'reset' && (
            <Field label="Repite la contraseña">
              <input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} autoComplete="new-password" style={inp} placeholder="Repite la contraseña" />
            </Field>
          )}
        </div>

        {error && (
          <div style={{ marginTop: 12, padding: '9px 12px', borderRadius: R.md, background: C.negativeBg, border: `1px solid ${C.negativeBorder}`, color: C.negative, fontSize: F.sizeSm }}>
            {error}
          </div>
        )}
        {info && (
          <div style={{ marginTop: 12, padding: '9px 12px', borderRadius: R.md, background: C.positiveBg, border: `1px solid ${C.positiveBorder}`, color: C.positive, fontSize: F.sizeSm }}>
            {info}
          </div>
        )}

        <button
          type="button"
          onClick={mode === 'signup' ? submitSignup : mode === 'login' ? submitLogin : submitReset}
          disabled={busy}
          style={{
            marginTop: 16, width: '100%', padding: '12px 16px', borderRadius: R.md, border: 'none',
            background: C.gradientPrimary, color: '#fff', fontWeight: 800, fontSize: F.sizeBase,
            cursor: busy ? 'not-allowed' : 'pointer', opacity: busy ? 0.7 : 1,
          }}
        >
          {busy ? 'Procesando…' : mode === 'signup' ? 'Crear cuenta' : mode === 'login' ? 'Entrar' : 'Guardar contraseña'}
        </button>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
          {mode === 'login' ? (
            <>
              <button type="button" onClick={() => { setMode('signup'); setError(null); setInfo(null); }} style={linkBtn}>
                Crear cuenta
              </button>
              <button type="button" onClick={forgot} disabled={busy} style={linkBtn}>
                ¿Olvidaste tu contraseña?
              </button>
            </>
          ) : mode === 'signup' ? (
            <button type="button" onClick={() => { setMode('login'); setError(null); setInfo(null); }} style={linkBtn}>
              Ya tengo cuenta · Entrar
            </button>
          ) : (
            <button type="button" onClick={() => { setMode('login'); setError(null); setInfo(null); }} style={linkBtn}>
              Volver a entrar
            </button>
          )}
        </div>

        <p style={{ margin: '14px 0 0', fontSize: F.sizeXs, color: C.textMuted, lineHeight: 1.5 }}>
          Al continuar aceptas los <a href="/terms" style={{ color: C.accent }}>Términos</a> y la <a href="/privacy" style={{ color: C.accent }}>Privacidad</a>. No es asesoría financiera.
        </p>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label style={{ display: 'grid', gap: 4, fontSize: F.sizeXs, color: C.textMuted }}>
      {label}
      {children}
    </label>
  );
}

const inp: React.CSSProperties = {
  width: '100%', padding: '11px 12px', borderRadius: R.md,
  border: `1px solid ${C.border}`, background: C.bgInput, color: C.textPrimary,
  fontSize: F.sizeBase, outline: 'none', boxSizing: 'border-box',
};

const linkBtn: React.CSSProperties = {
  padding: 0, border: 'none', background: 'transparent', color: C.accentLight,
  fontSize: F.sizeSm, fontWeight: 600, cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 3,
};

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.9 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.3-.4-3.5z"/>
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.1-11.3-7.6l-6.6 5.1C9.5 39.6 16.2 44 24 44z"/>
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.2 4.3-4.1 5.6l6.2 5.2C36.9 40.3 44 35 44 24c0-1.3-.1-2.3-.4-3.5z"/>
    </svg>
  );
}
