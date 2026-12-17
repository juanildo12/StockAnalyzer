'use client';

import { useCallback, useEffect, useState } from 'react';
import { colors as C, radius as R, font as F, spacing as S } from '@/src/utils/webTheme';
import type { XrayAnalysis, XrayComparison, XrayPositionInput } from '@/src/lib/portfolioXray/types';

interface Props {
  positions: XrayPositionInput[];
  onGoToPortfolio: () => void;
}

const RISK_COLORS: Record<string, string> = {
  low: C.positive,
  moderate: C.info,
  elevated: C.warning,
  high: C.negative,
  critical: C.negative,
};

const SEVERITY_COLORS: Record<string, string> = {
  high: C.negative,
  medium: C.warning,
  low: C.info,
};

function fmtMoney(n: number) {
  return `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

function fmtPct(n: number | null | undefined, digits = 1) {
  if (n === null || n === undefined || !Number.isFinite(n)) return 'N/A';
  return `${n >= 0 ? '+' : ''}${n.toFixed(digits)}%`;
}

function Gauge({ score, level }: { score: number; level: string }) {
  const color = RISK_COLORS[level] || C.textMuted;
  const radius = 64;
  const circumference = Math.PI * radius;
  const progress = Math.max(0, Math.min(100, score)) / 100;
  return (
    <svg width="170" height="100" viewBox="0 0 170 100" role="img" aria-label={`Risk score ${score} out of 100`}>
      <path d="M 21 84 A 64 64 0 0 1 149 84" fill="none" stroke={C.bgElevated} strokeWidth="12" strokeLinecap="round" />
      <path d="M 21 84 A 64 64 0 0 1 149 84" fill="none" stroke={color} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${circumference * progress} ${circumference}`} />
      <text x="85" y="72" textAnchor="middle" fill={C.textPrimary} fontSize="34" fontWeight="800" fontFamily={F.mono}>{score}</text>
      <text x="85" y="91" textAnchor="middle" fill={C.textMuted} fontSize="10" fontWeight="600">RISK / 100</text>
    </svg>
  );
}

function ComparisonChart({ comparison }: { comparison: XrayComparison }) {
  const points = comparison.points.filter((_, i) => i % Math.max(1, Math.floor(comparison.points.length / 80)) === 0 || i === comparison.points.length - 1);
  if (points.length < 2) return <div style={{ fontSize: F.sizeXs, color: C.textMuted }}>Not enough history for this period.</div>;
  const all = points.flatMap((p) => [p.portfolio, p.spy]);
  const min = Math.min(...all);
  const max = Math.max(...all);
  const range = Math.max(1, max - min);
  const w = 620;
  const h = 150;
  const toX = (i: number) => 8 + i / (points.length - 1) * (w - 16);
  const toY = (v: number) => 8 + (1 - (v - min) / range) * (h - 16);
  const path = (key: 'portfolio' | 'spy') => points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p[key]).toFixed(1)}`).join(' ');
  return (
    <svg width="100%" height={h} viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" role="img" aria-label={`Portfolio vs ${comparison.period} benchmark chart`}>
      <line x1="0" x2={w} y1={toY(100)} y2={toY(100)} stroke={C.border} strokeDasharray="4 4" />
      <path d={path('spy')} fill="none" stroke={C.textMuted} strokeWidth="2" />
      <path d={path('portfolio')} fill="none" stroke={C.accent} strokeWidth="2.5" />
    </svg>
  );
}

export default function PortfolioXrayView({ positions, onGoToPortfolio }: Props) {
  const [data, setData] = useState<XrayAnalysis | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedPeriod, setSelectedPeriod] = useState<string>('1Y');

  const load = useCallback(async (force = false) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/portfolio-xray', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ positions, force }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Could not analyze the portfolio');
      setData(json);
      if (json.comparisons?.length && !json.comparisons.some((c: XrayComparison) => c.period === selectedPeriod)) {
        setSelectedPeriod(json.comparisons.find((c: XrayComparison) => c.portfolioReturnPct !== null)?.period || json.comparisons[0].period);
      }
    } catch (err: any) {
      setError(err.message || 'Could not analyze the portfolio');
    } finally {
      setLoading(false);
    }
  }, [positions, selectedPeriod]);

  useEffect(() => { load(); }, [load]);

  if (positions.length === 0 && !loading && !error) {
    return (
      <div style={{ maxWidth: 'min(1360px, 100%)', margin: '0 auto', padding: S.lg, boxSizing: 'border-box' }}>
        <h1 style={{ fontSize: 26, color: C.textPrimary, margin: 0 }}>Portfolio X-Ray</h1>
        <div style={{ marginTop: S.lg, padding: S.xxl, textAlign: 'center', border: `1px solid ${C.border}`, borderRadius: R.lg, background: C.bgCard }}>
          <div style={{ fontSize: 40, marginBottom: S.md }}>🩻</div>
          <h2 style={{ margin: 0, color: C.textPrimary, fontSize: F.sizeXl }}>Add positions to see your X-Ray</h2>
          <p style={{ color: C.textMuted, fontSize: F.sizeSm, lineHeight: 1.6, maxWidth: 520, margin: `${S.sm} auto ${S.lg}` }}>
            Portfolio X-Ray uses the stocks and ETFs already saved in your Portfolio. Add a few positions first, then come back to see concentration, hidden themes, hidden risks, and SPY comparison.
          </p>
          <button onClick={onGoToPortfolio} style={{ padding: '10px 18px', borderRadius: R.md, border: 'none', background: C.accent, color: C.bg, fontWeight: 700, cursor: 'pointer' }}>Go to Portfolio</button>
          {data && <div style={{ marginTop: S.xl }}>Beginner plan below</div>}
        </div>
      </div>
    );
  }

  const comparison = data?.comparisons.find((c) => c.period === selectedPeriod) || data?.comparisons[0];
  const level = data?.riskLevel || 'low';

  return (
    <div style={{ maxWidth: 'min(1360px, 100%)', width: '100%', margin: '0 auto', padding: '4px 0 40px', boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: S.md, flexWrap: 'wrap', marginBottom: S.lg }}>
        <div style={{ flex: '1 1 360px' }}>
          <h1 style={{ fontSize: 26, fontWeight: 800, color: C.textPrimary, margin: 0 }}>Portfolio X-Ray</h1>
          <p style={{ color: C.textSecondary, fontSize: F.sizeSm, margin: '5px 0 0', lineHeight: 1.5 }}>
            See how much of your money depends on one name, one bet, or one theme — and compare your portfolio with the S&amp;P 500.
          </p>
        </div>
        <div style={{ display: 'flex', gap: S.sm, alignItems: 'center' }}>
          <span style={{ fontSize: F.sizeXs, color: C.textMuted }}>Using your saved Portfolio</span>
          <button onClick={() => load(true)} disabled={loading} style={{ padding: '7px 13px', borderRadius: R.md, border: `1px solid ${C.border}`, background: 'transparent', color: C.textSecondary, fontSize: F.sizeXs, fontWeight: 600, cursor: loading ? 'default' : 'pointer', opacity: loading ? 0.6 : 1 }}>
            {loading ? 'Analyzing…' : '↻ Refresh'}
          </button>
        </div>
      </div>

      {error && <div style={{ padding: S.md, borderRadius: R.md, border: `1px solid ${C.negative}55`, background: C.negativeBg, color: C.negative, fontSize: F.sizeSm, marginBottom: S.md }}>{error}</div>}
      {loading && !data && <div style={{ padding: 60, textAlign: 'center', color: C.textMuted, fontSize: F.sizeSm }}>Valuing positions and running the X-Ray…</div>}

      {data && (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(280px, 340px) 1fr', gap: S.md, marginBottom: S.md }}>
            <div style={{ padding: S.md, border: `1px solid ${C.border}`, borderRadius: R.lg, background: C.bgCard }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: S.sm }}>
                <span style={{ fontSize: F.sizeSm, fontWeight: 700, color: C.textSecondary }}>Portfolio risk</span>
                <span style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.06em', padding: '3px 9px', borderRadius: R.full, background: RISK_COLORS[level] + '22', color: RISK_COLORS[level], border: `1px solid ${RISK_COLORS[level]}55` }}>{level}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'center' }}><Gauge score={data.riskScore} level={level} /></div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: S.xs, marginTop: S.sm }}>
                {Object.entries(data.riskBreakdown).map(([key, value]) => (
                  <div key={key} style={{ padding: `${S.xs} ${S.sm}`, borderRadius: R.sm, background: C.bgElevated }}>
                    <div style={{ fontSize: 9, color: C.textMuted, textTransform: 'uppercase', letterSpacing: '0.06em' }}>{key}</div>
                    <div style={{ fontSize: F.sizeMd, fontWeight: 700, color: C.textPrimary, fontFamily: F.mono }}>{value}/100</div>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ padding: S.md, border: `1px solid ${C.border}`, borderRadius: R.lg, background: C.bgCard }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: S.sm, marginBottom: S.sm }}>
                <div style={{ fontSize: F.sizeSm, fontWeight: 700, color: C.textSecondary }}>Concentration by bet / theme</div>
                <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                  {data.comparisons.map((c) => (
                    <button key={c.period} onClick={() => setSelectedPeriod(c.period)} style={{ padding: '4px 8px', borderRadius: R.sm, border: `1px solid ${selectedPeriod === c.period ? C.accent : C.border}`, background: selectedPeriod === c.period ? C.accent + '22' : 'transparent', color: selectedPeriod === c.period ? C.accent : C.textMuted, fontSize: 10, fontWeight: 700, cursor: 'pointer' }}>{c.period}</button>
                  ))}
                </div>
              </div>
              {data.themes.length === 0 ? <div style={{ color: C.textMuted, fontSize: F.sizeSm }}>No positions to cluster.</div> : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: S.sm }}>
                  {data.themes.slice(0, 7).map((theme) => (
                    <div key={theme.theme}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: S.sm, fontSize: F.sizeXs, color: C.textSecondary, marginBottom: 3 }}>
                        <span>{theme.theme}</span><span style={{ fontFamily: F.mono, fontWeight: 700 }}>{theme.weightPct.toFixed(1)}%</span>
                      </div>
                      <div style={{ height: 8, borderRadius: R.full, background: C.bgElevated, overflow: 'hidden' }}>
                        <div style={{ width: `${Math.min(100, theme.weightPct)}%`, height: '100%', background: theme.weightPct >= 50 ? C.negative : theme.weightPct >= 30 ? C.warning : C.accent }} />
                      </div>
                      <div style={{ fontSize: 10, color: C.textMuted, marginTop: 2 }}>{theme.symbols.join(', ')}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {comparison && (
            <div style={{ padding: S.md, border: `1px solid ${C.border}`, borderRadius: R.lg, background: C.bgCard, marginBottom: S.md }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: S.md, flexWrap: 'wrap', marginBottom: S.md }}>
                <div>
                  <div style={{ fontSize: F.sizeSm, fontWeight: 700, color: C.textSecondary }}>{comparison.label} vs {data.benchmark}</div>
                  <div style={{ display: 'flex', gap: S.lg, marginTop: S.sm, flexWrap: 'wrap' }}>
                    <div><div style={{ fontSize: 10, color: C.textMuted }}>Portfolio</div><div style={{ fontSize: 22, fontWeight: 800, color: C.textPrimary, fontFamily: F.mono }}>{fmtPct(comparison.portfolioReturnPct, 2)}</div></div>
                    <div><div style={{ fontSize: 10, color: C.textMuted }}>{data.benchmark}</div><div style={{ fontSize: 22, fontWeight: 800, color: C.textSecondary, fontFamily: F.mono }}>{fmtPct(comparison.spyReturnPct, 2)}</div></div>
                    <div><div style={{ fontSize: 10, color: C.textMuted }}>Difference</div><div style={{ fontSize: 22, fontWeight: 800, color: comparison.beatsSpy === null ? C.textMuted : comparison.beatsSpy ? C.positive : C.negative, fontFamily: F.mono }}>{fmtPct(comparison.differencePp, 2)}</div></div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: S.md, fontSize: 10, color: C.textMuted }}>
                  <span><span style={{ display: 'inline-block', width: 14, height: 2, background: C.accent, verticalAlign: 'middle', marginRight: 5 }} />Portfolio</span>
                  <span><span style={{ display: 'inline-block', width: 14, height: 2, background: C.textMuted, verticalAlign: 'middle', marginRight: 5 }} />{data.benchmark}</span>
                </div>
              </div>
              <ComparisonChart comparison={comparison} />
              <div style={{ fontSize: 10, color: C.textMuted, lineHeight: 1.5, marginTop: S.sm }}>
                Historical comparison assumes today&apos;s portfolio weights over the selected window. It does not include deposits, withdrawals, dividends, or taxes.
              </div>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: S.md, marginBottom: S.md }}>
            <div style={{ padding: S.md, border: `1px solid ${C.border}`, borderRadius: R.lg, background: C.bgCard }}>
              <div style={{ fontSize: F.sizeSm, fontWeight: 700, color: C.textSecondary, marginBottom: S.md }}>Risks you may not have seen</div>
              {data.hiddenRisks.length === 0 ? (
                <div style={{ color: C.positive, fontSize: F.sizeSm }}>No major hidden-risk rule was triggered.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: S.sm }}>
                  {data.hiddenRisks.map((risk) => {
                    const color = SEVERITY_COLORS[risk.severity] || C.textMuted;
                    return (
                      <div key={risk.id} style={{ padding: S.sm, borderRadius: R.sm, background: C.bgElevated, borderLeft: `3px solid ${color}` }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: S.sm }}>
                          <span style={{ color: C.textPrimary, fontSize: F.sizeSm, fontWeight: 700 }}>{risk.title}</span>
                          <span style={{ color, fontSize: 9, fontWeight: 800, textTransform: 'uppercase' }}>{risk.severity}</span>
                        </div>
                        <div style={{ color: C.textSecondary, fontSize: F.sizeXs, lineHeight: 1.5, marginTop: 3 }}>{risk.detail}</div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div style={{ padding: S.md, border: `1px solid ${C.border}`, borderRadius: R.lg, background: C.bgCard }}>
              <div style={{ fontSize: F.sizeSm, fontWeight: 700, color: C.textSecondary, marginBottom: S.md }}>{data.positions.length ? 'Where to start next' : 'If you are just starting'}</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: S.sm }}>
                {data.beginnerGuide.map((step, index) => (
                  <div key={step.title} style={{ display: 'flex', gap: S.sm }}>
                    <span style={{ width: 22, height: 22, borderRadius: R.full, background: C.accent + '22', color: C.accent, fontSize: 10, fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{index + 1}</span>
                    <div><div style={{ color: C.textPrimary, fontSize: F.sizeSm, fontWeight: 700 }}>{step.title}</div><div style={{ color: C.textSecondary, fontSize: F.sizeXs, lineHeight: 1.5 }}>{step.detail}</div></div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div style={{ padding: S.md, border: `1px solid ${C.border}`, borderRadius: R.lg, background: C.bgCard, marginBottom: S.md }}>
            <div style={{ fontSize: F.sizeSm, fontWeight: 700, color: C.textSecondary, marginBottom: S.md }}>Holdings in the X-Ray</div>
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: F.sizeXs }}>
                <thead>
                  <tr style={{ color: C.textMuted, textAlign: 'left' }}>
                    <th style={{ padding: '6px 8px' }}>Symbol</th><th style={{ padding: '6px 8px' }}>Theme</th><th style={{ padding: '6px 8px', textAlign: 'right' }}>Shares</th><th style={{ padding: '6px 8px', textAlign: 'right' }}>Price</th><th style={{ padding: '6px 8px', textAlign: 'right' }}>Value</th><th style={{ padding: '6px 8px', textAlign: 'right' }}>Weight</th>
                  </tr>
                </thead>
                <tbody>
                  {data.positions.map((p) => (
                    <tr key={p.symbol} style={{ borderTop: `1px solid ${C.border}`, color: C.textSecondary }}>
                      <td style={{ padding: '8px', color: C.textPrimary, fontWeight: 800, fontFamily: F.mono }}>{p.symbol}</td>
                      <td style={{ padding: '8px' }}>{p.theme}<span style={{ color: C.textMuted, marginLeft: 6 }}>({p.themeConfidence})</span></td>
                      <td style={{ padding: '8px', textAlign: 'right', fontFamily: F.mono }}>{p.shares}</td>
                      <td style={{ padding: '8px', textAlign: 'right', fontFamily: F.mono }}>${p.price.toFixed(2)}</td>
                      <td style={{ padding: '8px', textAlign: 'right', fontFamily: F.mono }}>{fmtMoney(p.value)}</td>
                      <td style={{ padding: '8px', textAlign: 'right', fontFamily: F.mono, color: p.weightPct >= 30 ? C.warning : C.textPrimary }}>{p.weightPct.toFixed(1)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.warnings.length > 0 && <div style={{ color: C.warning, fontSize: 10, marginTop: S.sm }}>{data.warnings.join(' ')}</div>}
          </div>

          <div style={{ fontSize: 10, color: C.textMuted, lineHeight: 1.6, textAlign: 'center' }}>
            Educational analysis only — not personalized investment advice. Theme labels are inferred from symbol, sector, industry and notes; they can be wrong or incomplete. Data: Yahoo Finance. Generated {new Date(data.generatedAt).toLocaleString()}.
          </div>
        </>
      )}
    </div>
  );
}
