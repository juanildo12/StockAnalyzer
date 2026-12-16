'use client';

import { useEffect, useState } from 'react';
import { colors as C, radius as R, font as F, spacing as S } from '@/src/utils/webTheme';
import PriceVsEpsPanel from './PriceVsEpsPanel';

interface SearchResult {
  symbol: string;
  name: string;
}

const POPULAR = ['AAPL', 'MSFT', 'NVDA', 'TSLA', 'AMZN', 'SPY'];

export default function EpsValuationView({ initialSymbol = 'AAPL' }: { initialSymbol?: string }) {
  const [query, setQuery] = useState(initialSymbol || 'AAPL');
  const [symbol, setSymbol] = useState(initialSymbol || 'AAPL');
  const [suggestions, setSuggestions] = useState<SearchResult[]>([]);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 1) {
      setSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
        const json = await res.json();
        if (!cancelled) setSuggestions((json.results || []).slice(0, 6));
      } catch {
        if (!cancelled) setSuggestions([]);
      }
    }, 180);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query]);

  const select = (next: string) => {
    const clean = next.trim().toUpperCase();
    if (!clean) return;
    setQuery(clean);
    setSymbol(clean);
    setSuggestions([]);
  };

  return (
    <div style={{ padding: '24px', maxWidth: 'min(1360px, 100%)', margin: '0 auto', width: '100%', boxSizing: 'border-box' }}>
      <div style={{ marginBottom: S.lg }}>
        <h1 style={{
          margin: 0,
          color: C.textPrimary,
          fontSize: F.sizeXxl,
          fontWeight: 700,
        }}>
          Precio vs EPS
        </h1>
        <p style={{ margin: '6px 0 0', color: C.textMuted, fontSize: F.sizeSm }}>
          Valoración fundamental por EPS: escenarios Bear/Base/Bull, P/E histórico, crecimiento, forward, PEG y margen de seguridad. VPS = ventas por acción.
        </p>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          select(query);
        }}
        style={{ position: 'relative', marginBottom: S.md }}
      >
        <div style={{ display: 'flex', gap: S.sm }}>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value.toUpperCase())}
            placeholder="Ticker (ej. AAPL)"
            style={{
              flex: 1,
              padding: '12px 14px',
              borderRadius: R.md,
              border: `1px solid ${C.border}`,
              background: C.bgCard,
              color: C.textPrimary,
              fontSize: F.sizeBase,
              fontFamily: F.family,
              outline: 'none',
            }}
          />
          <button
            type="submit"
            style={{
              padding: '12px 20px',
              borderRadius: R.md,
              border: `1px solid ${C.accent}`,
              background: C.accent,
              color: C.bg,
              fontWeight: 700,
              cursor: 'pointer',
              fontFamily: F.family,
            }}
          >
            Consultar
          </button>
        </div>

        {suggestions.length > 0 && (
          <div style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 84,
            zIndex: 20,
            background: C.bgCard,
            border: `1px solid ${C.border}`,
            borderRadius: R.md,
            overflow: 'hidden',
            boxShadow: '0 12px 30px rgba(0,0,0,0.35)',
          }}>
            {suggestions.map((item) => (
              <button
                key={item.symbol}
                type="button"
                onClick={() => select(item.symbol)}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: S.md,
                  width: '100%',
                  padding: '10px 14px',
                  border: 'none',
                  borderBottom: `1px solid ${C.divider}`,
                  background: 'transparent',
                  color: C.textPrimary,
                  cursor: 'pointer',
                  textAlign: 'left',
                  fontFamily: F.family,
                }}
              >
                <span style={{ fontWeight: 700, fontFamily: F.mono }}>{item.symbol}</span>
                <span style={{ color: C.textMuted, fontSize: F.sizeXs }}>{item.name}</span>
              </button>
            ))}
          </div>
        )}
      </form>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: S.xs, marginBottom: S.lg }}>
        {POPULAR.map((item) => (
          <button
            key={item}
            onClick={() => select(item)}
            style={{
              padding: '5px 10px',
              borderRadius: R.full,
              border: `1px solid ${symbol === item ? C.accentBorder : C.border}`,
              background: symbol === item ? C.accent + '1A' : 'transparent',
              color: symbol === item ? C.accentLight : C.textSecondary,
              cursor: 'pointer',
              fontSize: F.sizeXs,
              fontFamily: F.mono,
            }}
          >
            {item}
          </button>
        ))}
      </div>

      <PriceVsEpsPanel symbol={symbol} />
    </div>
  );
}
