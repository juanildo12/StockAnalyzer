'use client';

import { colors as C, radius as R, font as F, shadow } from '@/src/utils/webTheme';
import { InlineOrbLoader } from '@/src/components/ThinkingOrbLoader';

export interface GuestPreviewAnalysis {
  quote: {
    symbol: string;
    shortName?: string;
    longName?: string;
    regularMarketPrice: number;
    regularMarketChange: number;
    regularMarketChangePercent: number;
    fiftyTwoWeekHigh: number;
    fiftyTwoWeekLow: number;
    targetMeanPrice: number;
    marketCap: number;
    peRatio: number;
  };
  summary: {
    buyZoneLow: number;
    buyZoneHigh: number;
    target1: number;
    target2: number;
    stopLoss: number;
    projectedPrice: number;
    potentialReturn: number;
    revenueGrowthPercent: number;
    profitMarginsPercent: number;
    peRatio: number;
    avgPe6Months: number;
    targetMeanPrice?: number;
    verdict: string;
  };
  technical: {
    rsi: number;
    sma50: number;
    sma200: number;
    trend: string;
    support: number;
    resistance: number;
    signal: string;
  };
  recommendation: {
    action: string;
    confidence: number;
    reasoning: string;
    targetPrice: number;
    stopLoss: number;
    buyZoneLow: number;
    buyZoneHigh: number;
  };
}

interface GuestAnalysisPreviewProps {
  data: GuestPreviewAnalysis | null;
  loading: boolean;
  error: string;
  symbol: string;
  onSignIn: () => void;
}

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function fmtPrice(value: unknown): string {
  const n = num(value);
  return n > 0 ? `$${n.toFixed(2)}` : '—';
}

function fmtCap(value: unknown): string {
  const n = num(value);
  if (n <= 0) return '—';
  if (n >= 1e12) return `$${(n / 1e12).toFixed(2)}T`;
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  return `$${n.toFixed(0)}`;
}

function fmtPct(value: unknown, digits = 1): string {
  const n = num(value);
  if (!n) return '—';
  return `${n.toFixed(digits)}%`;
}

function actionStyle(action: string) {
  const normalized = String(action || '').toUpperCase();
  if (normalized.includes('BUY')) {
    return { color: C.positive, background: C.positiveBg, border: C.positiveBorder };
  }
  if (normalized.includes('SELL')) {
    return { color: C.negative, background: C.negativeBg, border: C.negativeBorder };
  }
  return { color: C.warning, background: C.warningBg, border: C.warningBorder };
}

const LOCKED_FEATURES = [
  { title: 'Full fundamental report', desc: 'Cash, debt, margins, and year-over-year growth.' },
  { title: 'Graham Valuation + NNWC', desc: 'Fair value, FCF yield, and margin of safety.' },
  { title: 'Trading plan', desc: 'Entry, targets, stop, and risk/reward.' },
  { title: 'AI Coach', desc: 'Ask questions and refine your thesis with context.' },
  { title: 'Alerts and watchlist', desc: 'Track your levels and catalysts.' },
  { title: 'Briefing and trade picks', desc: 'Actionable ideas every morning.' },
];

export default function GuestAnalysisPreview({
  data,
  loading,
  error,
  symbol,
  onSignIn,
}: GuestAnalysisPreviewProps) {
  if (!loading && !error && !data) return null;

  const quote = data?.quote;
  const summary = data?.summary;
  const technical = data?.technical;
  const recommendation = data?.recommendation;
  const price = num(quote?.regularMarketPrice);
  const change = num(quote?.regularMarketChange);
  const changePct = num(quote?.regularMarketChangePercent);
  const target = num(quote?.targetMeanPrice) || num(summary?.targetMeanPrice) || num(recommendation?.targetPrice);
  const upside = target > 0 && price > 0 ? ((target / price) - 1) * 100 : null;
  const action = String(recommendation?.action || summary?.verdict || 'HOLD').toUpperCase();
  const tone = actionStyle(action);
  const companyName = quote?.longName || quote?.shortName || symbol;
  const buyLow = num(recommendation?.buyZoneLow) || num(summary?.buyZoneLow);
  const buyHigh = num(recommendation?.buyZoneHigh) || num(summary?.buyZoneHigh);
  const stop = num(recommendation?.stopLoss) || num(summary?.stopLoss);
  const pe = num(summary?.peRatio) || num(quote?.peRatio);
  const avgPe = num(summary?.avgPe6Months);
  const rsi = num(technical?.rsi);
  const revenueGrowth = num(summary?.revenueGrowthPercent);
  const profitMargin = num(summary?.profitMarginsPercent);
  const high52 = num(quote?.fiftyTwoWeekHigh);
  const low52 = num(quote?.fiftyTwoWeekLow);
  const isLimitError = /límite|limite/i.test(error);

  const metrics = [
    {
      label: 'Target price',
      value: target > 0 ? fmtPrice(target) : '—',
      hint: upside != null ? `${upside >= 0 ? '+' : ''}${upside.toFixed(1)}% vs price` : 'Analyst consensus',
      tone: upside != null && upside < 0 ? C.negative : C.textPrimary,
    },
    {
      label: 'Buy zone',
      value: buyLow > 0 && buyHigh > 0 ? `${fmtPrice(buyLow)} – ${fmtPrice(buyHigh)}` : '—',
      hint: 'Suggested range by the engine',
      tone: C.textPrimary,
    },
    {
      label: 'Stop loss',
      value: stop > 0 ? fmtPrice(stop) : '—',
      hint: 'Risk management',
      tone: C.negative,
    },
    {
      label: 'Current P/E',
      value: pe > 0 ? pe.toFixed(1) : '—',
      hint: avgPe > 0 ? `6m avg ${avgPe.toFixed(1)}` : 'Valuation',
      tone: C.textPrimary,
    },
    {
      label: 'RSI (14)',
      value: rsi > 0 ? rsi.toFixed(1) : '—',
      hint: technical?.trend || 'Momentum',
      tone: C.textPrimary,
    },
    {
      label: 'Revenue growth',
      value: revenueGrowth ? fmtPct(revenueGrowth) : '—',
      hint: 'Year over year',
      tone: revenueGrowth > 0 ? C.positive : C.negative,
    },
    {
      label: 'Profit margin',
      value: profitMargin ? fmtPct(profitMargin) : '—',
      hint: 'Profitability',
      tone: profitMargin > 0 ? C.positive : C.negative,
    },
    {
      label: '52-week range',
      value: low52 > 0 && high52 > 0 ? `${fmtPrice(low52)} – ${fmtPrice(high52)}` : '—',
      hint: 'Low / high',
      tone: C.textPrimary,
    },
  ];

  return (
    <div
      style={{
        position: 'relative',
        margin: '0 auto 40px',
        maxWidth: 1080,
        fontFamily: F.family,
      }}
    >
      <div
        style={{
          borderRadius: R.xl,
          background: C.bgCard,
          border: `1px solid ${C.border}`,
          boxShadow: shadow.lg,
          overflow: 'hidden',
        }}
      >
        {loading && (
          <div style={{ padding: '44px 28px', textAlign: 'center' }}>
            <InlineOrbLoader size={64} />
            <div style={{ marginTop: 16, fontSize: F.sizeLg, fontWeight: 700, color: C.textPrimary }}>
              Generating real analysis for {symbol || 'AAPL'}...
            </div>
            <p style={{ margin: '8px auto 0', maxWidth: 420, fontSize: F.sizeSm, color: C.textSecondary, lineHeight: 1.6 }}>
              We are reading price, fundamentals, technicals, and analyst consensus.
              No account, no credit card.
            </p>
          </div>
        )}

        {!loading && error && (
          <div style={{ padding: '36px 28px', textAlign: 'center' }}>
            <div style={{ fontSize: F.sizeXs, fontWeight: 800, letterSpacing: '0.12em', color: C.warning, textTransform: 'uppercase' }}>
              Preview
            </div>
            <h2 style={{ margin: '10px 0 8px', fontSize: F.sizeXxl, color: C.textPrimary, letterSpacing: '-0.02em' }}>
              {isLimitError ? 'You reached the trial limit' : 'We could not load the analysis'}
            </h2>
            <p style={{ margin: '0 auto 20px', maxWidth: 520, fontSize: F.sizeBase, color: C.textSecondary, lineHeight: 1.7 }}>
              {isLimitError
                ? 'Create a free account to keep analyzing stocks and unlock the full report.'
                : error}
            </p>
            <button
              type="button"
              onClick={onSignIn}
              style={{
                padding: '13px 26px', borderRadius: R.full, border: 'none',
                background: C.gradientPrimary, color: '#fff',
                fontSize: F.sizeBase, fontWeight: 800, cursor: 'pointer',
                boxShadow: `0 6px 18px ${C.accent30}`,
              }}
            >
              Create free account
            </button>
          </div>
        )}

        {!loading && !error && data && quote && (
          <>
            <div style={{ padding: '26px 28px 22px', borderBottom: `1px solid ${C.border}` }}>
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 18, flexWrap: 'wrap' }}>
                <div style={{ minWidth: 0 }}>
                  <div
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: 8,
                      padding: '5px 12px', borderRadius: R.full,
                      background: C.accent12, border: `1px solid ${C.accent25}`,
                      fontSize: F.sizeXs, fontWeight: 800, letterSpacing: '0.09em',
                      color: C.accentLight, textTransform: 'uppercase',
                    }}
                  >
                    Free preview · Real data
                  </div>
                  <h2 style={{ margin: '12px 0 6px', fontSize: F.sizeXxl, color: C.textPrimary, letterSpacing: '-0.02em', lineHeight: 1.2 }}>
                    <span style={{ fontFamily: F.mono }}>{quote.symbol}</span>{' '}
                    <span style={{ fontSize: F.sizeLg, fontWeight: 600, color: C.textSecondary }}>{companyName}</span>
                  </h2>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
                    <span style={{ fontSize: 30, fontWeight: 800, color: C.textPrimary, letterSpacing: '-0.03em' }}>
                      {price > 0 ? `$${price.toFixed(2)}` : '—'}
                    </span>
                    <span style={{ fontSize: F.sizeBase, fontWeight: 700, color: changePct >= 0 ? C.positive : C.negative }}>
                      {change >= 0 ? '+' : ''}{change.toFixed(2)} ({changePct >= 0 ? '+' : ''}{changePct.toFixed(2)}%)
                    </span>
                    <span style={{ fontSize: F.sizeSm, color: C.textMuted }}>
                      Cap. {fmtCap(quote.marketCap)}
                    </span>
                  </div>
                </div>
                <div
                  style={{
                    padding: '12px 18px', borderRadius: R.lg,
                    background: tone.background, border: `1px solid ${tone.border}`,
                    textAlign: 'center', minWidth: 132,
                  }}
                >
                  <div style={{ fontSize: F.sizeXs, fontWeight: 800, letterSpacing: '0.1em', color: tone.color, textTransform: 'uppercase' }}>
                    Engine signal
                  </div>
                  <div style={{ marginTop: 4, fontSize: F.sizeXl, fontWeight: 900, color: tone.color }}>
                    {action}
                  </div>
                  <div style={{ fontSize: F.sizeXs, color: C.textMuted }}>
                    {Math.max(0, Math.min(100, num(recommendation?.confidence)))}% confidence
                  </div>
                </div>
              </div>

              <div
                style={{
                  marginTop: 18, padding: '14px 16px', borderRadius: R.lg,
                  background: C.accent06, border: `1px solid ${C.accent20}`,
                }}
              >
                <div style={{ fontSize: F.sizeXs, fontWeight: 800, letterSpacing: '0.1em', color: C.accentLight, textTransform: 'uppercase' }}>
                  Why
                </div>
                <p style={{ margin: '6px 0 0', fontSize: F.sizeBase, color: C.textSecondary, lineHeight: 1.7 }}>
                  {recommendation?.reasoning || 'Analysis generated with the same engine used by Prospector users.'}
                </p>
              </div>
            </div>

            <div style={{ padding: '22px 28px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: 14, flexWrap: 'wrap' }}>
                <div style={{ fontSize: F.sizeXs, fontWeight: 800, letterSpacing: '0.1em', color: C.textMuted, textTransform: 'uppercase' }}>
                  Quick snapshot
                </div>
                <div style={{ fontSize: F.sizeXs, color: C.textMuted }}>
                  Not financial advice · Real market data
                </div>
              </div>
              <div
                className="guest-preview-metrics"
                style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10 }}
              >
                {metrics.map(metric => (
                  <div
                    key={metric.label}
                    style={{
                      padding: '12px 14px', borderRadius: R.lg,
                      background: C.bgElevated, border: `1px solid ${C.border}`,
                      minWidth: 0,
                    }}
                  >
                    <div style={{ fontSize: F.sizeXs, color: C.textMuted, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {metric.label}
                    </div>
                    <div style={{ marginTop: 5, fontSize: F.sizeBase, fontWeight: 800, color: metric.tone, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {metric.value}
                    </div>
                    <div style={{ marginTop: 2, fontSize: F.sizeXs, color: C.textMuted, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {metric.hint}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div style={{ padding: '0 28px 28px' }}>
              <div
                style={{
                  borderRadius: R.xl,
                  border: `1px solid ${C.accent25}`,
                  background: `linear-gradient(135deg, ${C.bgElevated} 0%, ${C.accent08} 100%)`,
                  padding: '22px',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
                  <div>
                    <div style={{ fontSize: F.sizeXs, fontWeight: 800, letterSpacing: '0.1em', color: C.accentLight, textTransform: 'uppercase' }}>
                      Unlock the full analysis
                    </div>
                    <h3 style={{ margin: '6px 0 4px', fontSize: F.sizeXl, color: C.textPrimary, letterSpacing: '-0.02em' }}>
                      What is already ready for {quote.symbol}
                    </h3>
                    <p style={{ margin: 0, fontSize: F.sizeSm, color: C.textSecondary, lineHeight: 1.6 }}>
                      Create your free account and open the full report, trading plan, and AI Coach.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onSignIn}
                    className="guest-preview-cta"
                    style={{
                      padding: '13px 22px', borderRadius: R.full, border: 'none',
                      background: C.gradientPrimary, color: '#fff',
                      fontSize: F.sizeBase, fontWeight: 800, cursor: 'pointer',
                      boxShadow: `0 6px 18px ${C.accent30}`, whiteSpace: 'nowrap',
                    }}
                  >
                    Create free account
                  </button>
                </div>

                <div
                  className="guest-preview-locked"
                  style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, marginTop: 18 }}
                >
                  {LOCKED_FEATURES.map(feature => (
                    <div
                      key={feature.title}
                      style={{
                        display: 'flex', alignItems: 'flex-start', gap: 10,
                        padding: '11px 12px', borderRadius: R.lg,
                        background: C.bgCard50, border: `1px solid ${C.border}`,
                      }}
                    >
                      <span
                        aria-hidden="true"
                        style={{
                          flex: '0 0 auto', width: 20, height: 20, borderRadius: R.full,
                          border: `1px solid ${C.accentBorder}`,
                          background: C.accent12, color: C.accentLight,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 11, fontWeight: 900,
                        }}
                      >
                        ✓
                      </span>
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: F.sizeSm, fontWeight: 700, color: C.textPrimary }}>{feature.title}</div>
                        <div style={{ marginTop: 1, fontSize: F.sizeXs, color: C.textMuted, lineHeight: 1.5 }}>{feature.desc}</div>
                      </div>
                    </div>
                  ))}
                </div>

                <p style={{ margin: '14px 0 0', fontSize: F.sizeXs, color: C.textMuted, lineHeight: 1.6 }}>
                  No credit card · One-click Google sign-in · 5 free analyses per day
                </p>
              </div>
            </div>

            <div style={{ padding: '0 28px 24px' }}>
              <div style={{ fontSize: F.sizeXs, color: C.textMuted, lineHeight: 1.6 }}>
                Preview generated with real market data. The signal and levels are
                informational and do not constitute financial advice.
              </div>
            </div>
          </>
        )}
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        @media (max-width: 760px) {
          .guest-preview-metrics { grid-template-columns: repeat(2, minmax(0, 1fr)) !important; }
          .guest-preview-locked { grid-template-columns: 1fr !important; }
          .guest-preview-cta { width: 100%; }
        }
      `}} />
    </div>
  );
}
