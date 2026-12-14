'use client';

import { useEffect, useMemo, useState } from 'react';
import { colors as C, font as F, radius as R } from '@/src/utils/webTheme';

interface AdminXPostBoxProps<T> {
  data: T;
  visible: boolean;
  isWindow: (date: Date) => boolean;
  buildPost: (data: T, seed?: number) => string;
  title: string;
  description: string;
}

export default function AdminXPostBox<T>({
  data,
  visible,
  isWindow,
  buildPost,
  title,
  description,
}: AdminXPostBoxProps<T>) {
  const initial = useMemo(() => buildPost(data), [buildPost, data]);
  const [post, setPost] = useState(initial);
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState('');
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
    const id = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    setPost(initial);
    setCopied(false);
    setCopyError('');
  }, [initial]);

  if (!visible || !now || !isWindow(now)) return null;

  const tooLong = post.length > 280;
  const xUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(post)}`;

  async function copyPost() {
    try {
      await navigator.clipboard.writeText(post);
      setCopied(true);
      setCopyError('');
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopyError('No se pudo copiar. Selecciona el texto manualmente.');
    }
  }

  return (
    <div style={{
      marginTop: 14, padding: '13px 14px', borderRadius: R.lg,
      background: C.bgCard, border: `1px solid ${C.accentBorder}`,
      boxShadow: `0 10px 30px ${C.accent}10`,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
          <h4 style={{ margin: 0, fontSize: 13, fontWeight: 800, color: C.textPrimary }}>{title}</h4>
          <span style={{
            fontSize: 9.5, fontWeight: 800, padding: '2px 7px', borderRadius: R.full,
            background: C.accent12, color: C.accent, border: `1px solid ${C.accentBorder}`,
          }}>
            Solo admin
          </span>
        </div>
        <span style={{ fontSize: 10.5, color: tooLong ? C.negative : C.textMuted, fontFamily: F.mono }}>
          {post.length}/280
        </span>
      </div>

      <div style={{ fontSize: 11, color: C.textMuted, marginBottom: 8 }}>{description}</div>

      <textarea
        value={post}
        onChange={(event) => { setPost(event.target.value); setCopied(false); }}
        rows={7}
        style={{
          width: '100%', boxSizing: 'border-box', resize: 'vertical',
          padding: '10px 12px', borderRadius: R.md,
          background: C.bg, border: `1px solid ${tooLong ? C.negativeBorder : C.border}`,
          color: C.textPrimary, fontFamily: F.family, fontSize: 12.5, lineHeight: 1.5,
        }}
      />

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginTop: 9 }}>
        <button
          type="button"
          onClick={() => void copyPost()}
          style={{
            padding: '6px 11px', borderRadius: R.sm, border: `1px solid ${C.border}`,
            background: C.bgElevated, color: copied ? C.positive : C.textSecondary,
            fontWeight: 700, fontSize: 11.5, cursor: 'pointer', fontFamily: F.family,
          }}
        >
          {copied ? '✓ Copiado' : 'Copiar texto'}
        </button>
        <a
          href={xUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            padding: '6px 11px', borderRadius: R.sm, border: 'none',
            background: C.accent, color: '#fff', fontWeight: 800,
            fontSize: 11.5, textDecoration: 'none', fontFamily: F.family,
          }}
        >
          Abrir en X ↗
        </a>
        <button
          type="button"
          onClick={() => {
            setPost(buildPost(data, Date.now()));
            setCopied(false);
            setCopyError('');
          }}
          style={{
            padding: '6px 11px', borderRadius: R.sm, border: `1px solid ${C.border}`,
            background: 'transparent', color: C.textMuted,
            fontWeight: 600, fontSize: 11.5, cursor: 'pointer', fontFamily: F.family,
          }}
        >
          Regenerar
        </button>
        {tooLong && <span style={{ fontSize: 10.5, color: C.negative }}>Supera los 280 caracteres de X.</span>}
        {copyError && <span style={{ fontSize: 10.5, color: C.negative }}>{copyError}</span>}
      </div>
    </div>
  );
}
