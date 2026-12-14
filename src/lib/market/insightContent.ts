// Content generator for the Market Insight Engine.
//
// Turns a detected theme + measured context into editorial copy. Every numeric
// claim is derived from the context; interpretations are hedged. Variants are
// chosen deterministically from a seed so "Regenerar" produces different
// wording without refetching data.

import type { InsightContext, InsightThemeId, SectorPerf } from './insights';

export interface InsightContent {
  headline: string;
  observation: string;
  interpretation: string;
  takeaway: string;
  cta: string;
  versions: {
    institutional: string;
    provocative: string;
    educational: string;
  };
  xPost: string;
}

const X_MAX = 280;

function fmtPct(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return 'N/A';
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
}
function fmtNum(v: number | null | undefined, digits = 2): string {
  if (v == null || !Number.isFinite(v)) return 'N/A';
  return v.toFixed(digits);
}
function fmtCompact(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return 'N/A';
  const abs = Math.abs(v);
  if (abs >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return v.toFixed(0);
}
function sectorList(sectors: SectorPerf[]): string {
  return sectors.map(s => `${s.name} ${fmtPct(s.ret1d)}`).join(', ');
}

function strHash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function makePicker(seed: number, theme: string) {
  let s = (Math.imul(seed | 0, 2654435761) ^ strHash(theme)) >>> 0;
  return <T,>(arr: T[]): T => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return arr[s % arr.length];
  };
}

const CTA_BANK = [
  'Track the market. Manage your risk.',
  'Watch the structure, not just the headline.',
  'Context first. Conviction second. Risk always.',
  'Follow the evidence, not the noise.',
  'Read the market. Respect the trend.',
];

interface ThemePack {
  headline: (ctx: InsightContext) => string;
  observations: Array<(ctx: InsightContext) => string>;
  interpretations: Array<(ctx: InsightContext) => string>;
  takeaways: Array<(ctx: InsightContext) => string>;
  provocative: Array<(ctx: InsightContext) => string>;
  educational: Array<(ctx: InsightContext) => string>;
  instruments: (ctx: InsightContext) => string[];
}

const PACKS: Record<InsightThemeId, ThemePack> = {
  'index-divergence': {
    headline: ctx => (ctx.qqq1d != null && ctx.spy1d != null && ctx.qqq1d < ctx.spy1d ? 'Growth carried the downside' : 'Growth carried the upside'),
    observations: [
      ctx => `S&P 500 ${fmtPct(ctx.spy1d)} vs. Nasdaq 100 ${fmtPct(ctx.qqq1d)} (${fmtPct((ctx.qqq1d ?? 0) - (ctx.spy1d ?? 0))} gap).`,
      ctx => `The S&P 500 moved ${fmtPct(ctx.spy1d)} while the Nasdaq 100 moved ${fmtPct(ctx.qqq1d)}.`,
      ctx => `Large-cap indices diverged today: S&P ${fmtPct(ctx.spy1d)}, Nasdaq 100 ${fmtPct(ctx.qqq1d)}, Russell 2000 ${fmtPct(ctx.iwm1d)}.`,
    ],
    interpretations: [
      ctx => (ctx.qqq1d != null && ctx.spy1d != null && ctx.qqq1d < ctx.spy1d
        ? 'Growth stocks led the decline, while the broader index showed relative resilience.'
        : 'Growth led the advance, but leadership this concentrated is worth watching.'),
      ctx => (ctx.qqq1d != null && ctx.spy1d != null && ctx.qqq1d < ctx.spy1d
        ? 'The weakness was concentrated in tech-heavy exposure; the average index did better than the headline suggests.'
        : 'The rally leaned on large-cap growth; participation beyond that is the open question.'),
      ctx => `This gap is more consistent with rotation inside the market than with a uniform move.`,
    ],
    takeaways: [
      ctx => (ctx.qqq1d != null && ctx.spy1d != null && ctx.qqq1d < ctx.spy1d
        ? 'This looks more like rotation than a broad risk-off move.'
        : 'Concentration drives rallies, but it also amplifies the next pullback.'),
      () => 'Where money moves matters more than where the index closes.',
      () => 'Indexes are averages; the story is in what they hide.',
    ],
    provocative: [
      ctx => (ctx.qqq1d != null && ctx.spy1d != null && ctx.qqq1d < ctx.spy1d
        ? 'The index looked calm. Underneath, growth was the exit door.'
        : 'The index rose, but one group did the work. That is not the same as health.'),
      () => 'A single divergence is noise. A persistent one is positioning.',
    ],
    educational: [
      () => 'Divergence between cap-weighted indices shows leadership, not participation. Compare equal-weight and breadth before calling it a regime.',
      () => 'Growth and the broad index react differently to rates and duration. The gap is a clue, not a conclusion.',
    ],
    instruments: () => ['SPY', 'QQQ', 'IWM', 'RSP'],
  },

  'breadth-divergence': {
    headline: () => 'Index up, market unconvinced',
    observations: [
      ctx => `S&P 500 ${fmtPct(ctx.spy1d)} vs. equal-weight S&P ${fmtPct(ctx.rsp1d)}.`,
      ctx => `${ctx.advancers ?? 'N/A'} advancers vs. ${ctx.decliners ?? 'N/A'} decliners in the large-cap sample.`,
      ctx => `Equal-weight S&P ${fmtPct(ctx.rsp1d)} against a cap-weighted S&P ${fmtPct(ctx.spy1d)}.`,
    ],
    interpretations: [
      ctx => ((ctx.spy1d ?? 0) > 0 && (ctx.breadthPct ?? 100) < 40
        ? 'The index rose, but most stocks did not follow. Strength was narrow.'
        : 'The index and the average stock told different stories today.'),
      ctx => ((ctx.spy1d ?? 0) < 0 && (ctx.breadthPct ?? 0) > 60
        ? 'The index fell, yet more stocks advanced than declined. That is a rotation signal, not capitulation.'
        : 'Participation did not confirm the headline index move.'),
      () => 'Narrow leadership can persist, but it leaves the index fragile.',
    ],
    takeaways: [
      () => 'Breadth is the difference between a healthy trend and a crowded one.',
      () => 'When the index and the average stock disagree, trust the average stock for risk.',
      () => 'A rally carried by a few names is a bet on those names.',
    ],
    provocative: [
      ctx => ((ctx.breadthPct ?? 100) < 40 ? 'The index went up. Most stocks did not. That is not breadth, that is a headline.' : 'Weak breadth under a falling index often marks rotation, not the end.'),
      () => 'If you only watch the index, you are watching the winners hide the losers.',
    ],
    educational: [
      () => 'Equal-weight indices and advance/decline lines strip out size bias, which is why they diverge from cap-weighted benchmarks.',
      () => 'Breadth measures participation. An index can rise while participation falls, and that gap usually resolves one way or the other.',
    ],
    instruments: () => ['SPY', 'RSP'],
  },

  'small-cap-risk': {
    headline: ctx => ((ctx.iwm1d ?? 0) < (ctx.spy1d ?? 0) ? 'Small caps lagged' : 'Small caps led'),
    observations: [
      ctx => `Russell 2000 ${fmtPct(ctx.iwm1d)} vs. S&P 500 ${fmtPct(ctx.spy1d)} (${fmtPct((ctx.iwm1d ?? 0) - (ctx.spy1d ?? 0))} gap).`,
      ctx => `Small caps moved ${fmtPct(ctx.iwm1d)} while large caps moved ${fmtPct(ctx.spy1d)}.`,
    ],
    interpretations: [
      ctx => ((ctx.iwm1d ?? 0) < (ctx.spy1d ?? 0)
        ? 'Small caps lagged, which is often consistent with tighter liquidity or a more defensive tone.'
        : 'Small caps led, a sign that risk appetite is broadening beyond mega caps.'),
      ctx => ((ctx.iwm1d ?? 0) < (ctx.spy1d ?? 0)
        ? 'Domestic, rate-sensitive companies underperformed. That usually says something about the cost of capital.'
        : 'When small caps outperform, it is usually about liquidity, not just sentiment.'),
    ],
    takeaways: [
      ctx => ((ctx.iwm1d ?? 0) < (ctx.spy1d ?? 0)
        ? 'Small-cap underperformance is a liquidity warning worth respecting.'
        : 'Broadening participation is healthier than a mega-cap-only rally.'),
      () => 'Small caps are the market’s liquidity thermometer.',
    ],
    provocative: [
      () => 'Watch small caps. They tell you what the index is trying to hide.',
      () => 'The Russell 2000 does not care about your mega-cap narrative.',
    ],
    educational: [
      () => 'Small caps carry more refinancing and liquidity risk, so their relative performance often front-runs regime changes.',
      () => 'Relative performance is not a flow measure; it reflects price, not confirmed capital movement.',
    ],
    instruments: () => ['SPY', 'IWM'],
  },

  'sector-rotation': {
    headline: () => 'Sector rotation',
    observations: [
      ctx => `Leaders: ${sectorList(ctx.topSectors)}. Laggards: ${sectorList(ctx.bottomSectors)}.`,
      ctx => `${ctx.topSectors[0]?.name ?? 'Leaders'} ${fmtPct(ctx.topSectors[0]?.ret1d)} vs. ${ctx.bottomSectors[0]?.name ?? 'laggards'} ${fmtPct(ctx.bottomSectors[0]?.ret1d)}.`,
    ],
    interpretations: [
      ctx => ((ctx.growthSpread ?? 0) < -0.3
        ? 'Defensives beat growth. That is usually about duration and risk appetite, not stock picking.'
        : (ctx.growthSpread ?? 0) > 0.3
          ? 'Growth led defensives, consistent with a more risk-seeking tone.'
          : (ctx.cyclicalSpread ?? 0) > 0.3
            ? 'Cyclicals beat defensives, which often tracks economic optimism.'
            : 'Leadership was mixed and did not settle into a clean risk-on or risk-off pattern.'),
      ctx => `The spread between the best and worst sector was ${fmtPct(ctx.sectorSpread)}, with dispersion at ${fmtNum(ctx.sectorDispersion, 2)}.`,
      () => 'Rotation is about where the next dollar goes, not just where today’s return landed.',
    ],
    takeaways: [
      () => 'Sector leadership is a map of risk appetite. Read it before the index.',
      () => 'Relative performance shows leadership, not confirmed capital flows.',
      () => 'When leadership rotates, positioning usually follows.',
    ],
    provocative: [
      ctx => `${ctx.topSectors[0]?.name ?? 'One sector'} won. ${ctx.bottomSectors[0]?.name ?? 'Another'} lost. That is not a market move, that is a rotation.`,
      () => 'The index averages the story. The sectors tell it.',
    ],
    educational: [
      () => 'Sector rotation reflects changing expectations for growth, rates and risk. Cyclicals lead early cycles; defensives lead late ones.',
      () => 'Comparing sector returns is a relative measure. It does not prove where capital actually flowed.',
    ],
    instruments: ctx => ctx.sectors.slice(0, 5).map(s => s.symbol),
  },

  'volatility-divergence': {
    headline: () => 'Volatility divergence',
    observations: [
      ctx => `S&P 500 ${fmtPct(ctx.spy1d)} while VIX ${fmtPct(ctx.vixChange1d)} to ${fmtNum(ctx.vix)}.`,
      ctx => `VIX at ${fmtNum(ctx.vix)} (${fmtPct(ctx.vixChange1d)}) with VIX/VIX3M at ${fmtNum(ctx.vixTerm)}.`,
    ],
    interpretations: [
      ctx => ((ctx.spy1d ?? 0) < 0 && (ctx.vixChange1d ?? 0) < 1.5
        ? 'The index fell but volatility barely moved. That can signal complacency or a well-hedged market.'
        : (ctx.spy1d ?? 0) > 0 && (ctx.vixChange1d ?? 0) > 3
          ? 'Stocks rose while volatility rose too. That is a warning that the rally is not trusted.'
          : (ctx.vixTerm ?? 0) > 1
            ? 'The VIX curve is in backwardation, a sign of near-term stress priced into options.'
            : 'Volatility is pricing the current move as contained, not as the start of a regime shift.'),
      ctx => (ctx.atmIv != null && ctx.realizedVol20 != null && ctx.atmIv < ctx.realizedVol20 * 0.9
        ? 'Implied volatility sits below realized volatility — options are pricing less drama than the tape is delivering.'
        : 'Implied and realized volatility are broadly aligned, so the options market is not screaming either way.'),
    ],
    takeaways: [
      () => 'Price and volatility disagreeing is a signal to check hedging, not to chase.',
      () => 'VIX measures implied risk, not positioning or flows.',
      () => 'Low volatility is not the same as low risk.',
    ],
    provocative: [
      () => 'The market fell and volatility did not care. That is either calm or complacency — and they look identical until they do not.',
      () => 'Cheap volatility is a subsidy for risk-takers until it is not.',
    ],
    educational: [
      () => 'VIX is the market’s 30-day implied volatility estimate. Backwardation (VIX > VIX3M) often precedes stress; contango signals calm.',
      () => 'Implied vs realized volatility shows whether options are expensive or cheap relative to actual movement.',
    ],
    instruments: () => ['SPY', '^VIX', '^VIX3M'],
  },

  'options-positioning': {
    headline: () => 'Options positioning',
    observations: [
      ctx => `SPY put/call volume ${fmtNum(ctx.pcrVolume)}; net GEX ${fmtCompact(ctx.netGex)}; gamma flip ${fmtNum(ctx.gammaFlip)}.`,
      ctx => `Put/call volume ${fmtNum(ctx.pcrVolume)} (OI ${fmtNum(ctx.pcrOi)}) with spot ${fmtPct(ctx.spotVsFlipPct)} from the gamma flip.`,
    ],
    interpretations: [
      ctx => ((ctx.gammaRegime === 'negative')
        ? 'Net gamma is negative, a regime where dealer hedging can amplify moves in either direction.'
        : (ctx.gammaRegime === 'positive')
          ? 'Net gamma is positive, a regime where hedging tends to dampen moves and pin price to levels.'
          : 'Gamma exposure is muted, so options positioning is not a strong driver right now.'),
      ctx => ((ctx.pcrVolume ?? 1) > 1.15
        ? 'Put volume is elevated relative to calls, often a sign of demand for downside protection.'
        : (ctx.pcrVolume ?? 1) < 0.7
          ? 'Call volume dominates, which can reflect upside speculation or covered-call supply.'
          : 'The put/call balance is close to neutral and does not add a directional vote.'),
    ],
    takeaways: [
      () => 'Open interest alone does not reveal dealer positioning; gamma is an estimate.',
      () => 'Options structure tells you about hedging pressure, not the direction of the next move.',
      () => 'Treat positioning as context, never as a standalone entry signal.',
    ],
    provocative: [
      ctx => ((ctx.gammaRegime === 'negative') ? 'Negative gamma means the market’s shock absorbers are off.' : 'Positive gamma pins price — until it stops.'),
      () => 'Everyone reads open interest. Almost nobody knows who is on the other side.',
    ],
    educational: [
      () => 'Gamma exposure estimates how dealer hedging changes with price. Negative gamma amplifies moves; positive gamma suppresses them.',
      () => 'A put/call ratio above 1 means more put activity than call activity; it is a sentiment read, not a forecast.',
    ],
    instruments: () => ['SPY', 'SPY options'],
  },

  'trend-breakout': {
    headline: ctx => (ctx.failedBreakout ? 'Failed breakout' : ctx.failedBreakdown ? 'Failed breakdown' : ctx.new20dHigh ? '20-day breakout' : '20-day breakdown'),
    observations: [
      ctx => `SPY closed ${fmtNum(ctx.spyClose)} relative to the 20-day range ${fmtNum(ctx.prior20dLow)}–${fmtNum(ctx.prior20dHigh)}.`,
      ctx => `SPY ${ctx.new20dHigh || ctx.failedBreakout ? 'tested the 20-day high' : 'tested the 20-day low'} on ${ctx.volumeRatio != null ? `${ctx.volumeRatio.toFixed(2)}x` : 'N/A'} average volume.`,
    ],
    interpretations: [
      ctx => (ctx.failedBreakout
        ? 'The index pushed above the 20-day high but closed back inside the range. Failed breakouts often mark exhaustion.'
        : ctx.failedBreakdown
          ? 'The index broke below the 20-day low but reclaimed it. Failed breakdowns can mark absorption.'
          : ctx.new20dHigh
            ? 'The index closed at a new 20-day high, but one session is not confirmation without follow-through.'
            : 'The index closed at a new 20-day low, a sign that sellers still control the short-term trend.'),
      ctx => (ctx.volumeRatio != null && ctx.volumeRatio >= 1.2
        ? 'Volume expanded above its 20-day average, which gives the move more credibility.'
        : 'Volume was not elevated, so the move lacks conviction confirmation.'),
    ],
    takeaways: [
      () => 'Breakouts need follow-through; a single close is a hypothesis, not a trend.',
      () => 'Failed breakouts are often more informative than the breakout itself.',
      () => 'Price action is the final arbiter; indicators lag it.',
    ],
    provocative: [
      ctx => (ctx.failedBreakout ? 'It broke out, then gave it all back. That is not strength — that is trapped buyers.' : 'The breakout everyone wanted happened. Now the market has to prove it.'),
      () => 'One candle is a story. Follow-through is evidence.',
    ],
    educational: [
      () => 'A 20-day breakout is a short-term momentum signal. Without volume confirmation and follow-through, failure rates rise.',
      () => 'Failed breakouts trap late buyers, which can fuel the opposite move as stops trigger.',
    ],
    instruments: () => ['SPY'],
  },

  'momentum-divergence': {
    headline: ctx => (ctx.rsiDivergence === 'bearish' ? 'Bearish momentum divergence' : 'Bullish momentum divergence'),
    observations: [
      ctx => `SPY made a new 20-day ${ctx.rsiDivergence === 'bearish' ? 'high' : 'low'} while RSI moved ${fmtNum(ctx.rsiDivergencePoints, 1)} points the other way.`,
      ctx => `RSI at ${fmtNum(ctx.rsi, 1)} against a fresh 20-day ${ctx.rsiDivergence === 'bearish' ? 'high' : 'low'}.`,
    ],
    interpretations: [
      ctx => (ctx.rsiDivergence === 'bearish'
        ? 'Price made a higher high while momentum made a lower high. That often precedes a pause or a pullback.'
        : 'Price made a lower low while momentum made a higher low. That can mark selling exhaustion.'),
      () => 'Divergences are warnings about momentum, not guarantees of reversal.',
    ],
    takeaways: [
      () => 'Momentum divergence is a warning, not a trade signal on its own.',
      () => 'Momentum leads price at turning points — sometimes by days, sometimes not at all.',
    ],
    provocative: [
      () => 'Price made a new high. Momentum did not. Someone is lying, and it is usually the price.',
      () => 'Divergence is the market whispering that the move is tired.',
    ],
    educational: [
      () => 'RSI divergence compares the direction of price extremes with the direction of momentum, highlighting weakening conviction.',
      () => 'Divergences can persist for weeks in strong trends, so they need price confirmation before acting.',
    ],
    instruments: () => ['SPY'],
  },

  'credit-risk': {
    headline: ctx => ((ctx.creditSpread ?? 0) < 0 ? 'Credit risk appetite weakened' : 'Credit risk appetite improved'),
    observations: [
      ctx => `High yield ${fmtPct(ctx.hyg1d)} vs. Treasuries ${fmtPct(ctx.ief1d)} (spread ${fmtPct(ctx.creditSpread)}).`,
      ctx => `HYG ${fmtPct(ctx.hyg1d)}, IEF ${fmtPct(ctx.ief1d)}, gold ${fmtPct(ctx.gld1d)}.`,
    ],
    interpretations: [
      ctx => ((ctx.creditSpread ?? 0) < 0
        ? 'High yield underperformed Treasuries, a defensive tilt consistent with tighter risk appetite.'
        : 'High yield outperformed Treasuries, consistent with healthy risk appetite in credit.'),
      ctx => ((ctx.gld1d ?? 0) > 0.3 && (ctx.spy1d ?? 0) < 0
        ? 'Gold rising alongside a falling stock market adds a safe-haven confirmation.'
        : 'Cross-asset moves were mixed, so credit is not giving a clean signal.'),
    ],
    takeaways: [
      () => 'Credit leads equities at regime turns; treat it as a warning system.',
      () => 'Cross-asset agreement is stronger evidence than any single market.',
    ],
    provocative: [
      () => 'Credit does not panic quietly. If it is moving, equities usually follow.',
      () => 'Watch high yield before you trust the stock index.',
    ],
    educational: [
      () => 'High yield spreads widen before equity stress because credit investors are senior in the capital stack and more sensitive to default risk.',
      () => 'Cross-asset signals are strongest when credit, volatility and safe havens agree.',
    ],
    instruments: () => ['HYG', 'IEF', 'TLT', 'GLD'],
  },

  'sentiment-divergence': {
    headline: () => 'Price vs sentiment',
    observations: [
      ctx => `S&P 500 ${fmtPct(ctx.spy1d)} while Market Pulse reads ${ctx.pulseScore != null ? Math.round(ctx.pulseScore) : 'N/A'}/100 (${ctx.pulseZone ?? 'unknown'}).`,
      ctx => `Price moved ${fmtPct(ctx.spy1d)} against a sentiment score of ${ctx.pulseScore != null ? Math.round(ctx.pulseScore) : 'N/A'}/100.`,
    ],
    interpretations: [
      ctx => ((ctx.spy1d ?? 0) > 0 && (ctx.pulseScore ?? 50) < 40
        ? 'Price rose while sentiment stayed fearful. That gap can signal a contrarian setup or a rally the crowd does not trust.'
        : 'Price fell while sentiment stayed greedy. That combination often flags complacency.'),
      () => 'Sentiment extremes are context, not timing tools.',
    ],
    takeaways: [
      () => 'When price and sentiment disagree, ask who is offside.',
      () => 'Sentiment is a contrarian hint, never a standalone signal.',
    ],
    provocative: [
      () => 'The market is up and everyone is still scared. That is either a gift or a trap.',
      () => 'Sentiment is a mirror, not a map.',
    ],
    educational: [
      () => 'Sentiment indices aggregate positioning and fear. Extreme readings are contrarian, but they can stay extreme for a long time.',
      () => 'Price-sentiment divergence shows where conviction and action do not match.',
    ],
    instruments: () => ['SPY', 'MARKET_PULSE'],
  },
};

function cleanInstruments(list: string[]): string[] {
  return list.filter(s => /^[A-Z^][A-Z0-9.\-]{0,9}$/.test(s) && s !== 'SPY options' && s !== 'MARKET_PULSE' && s !== 'BREADTH_SAMPLE');
}

function tagsFor(instruments: string[]): string {
  return cleanInstruments(instruments).slice(0, 4).map(s => `$${s}`).join(' ');
}

function trimToLimit(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit - 1);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > limit * 0.6 ? cut.slice(0, lastSpace) : cut).trimEnd()}…`;
}

export function buildInsightContent(theme: InsightThemeId, ctx: InsightContext, seed: number): InsightContent {
  const pack = PACKS[theme];
  const pick = makePicker(seed, theme);

  const headline = pack.headline(ctx);
  const observation = pick(pack.observations)(ctx);
  const interpretation = pick(pack.interpretations)(ctx);
  const takeaway = pick(pack.takeaways)(ctx);
  const cta = pick(CTA_BANK);
  const provocative = pick(pack.provocative)(ctx);
  const educational = pick(pack.educational)(ctx);
  const instruments = pack.instruments(ctx);

  const institutional = `${observation} ${interpretation} ${takeaway}`;

  const tags = tagsFor(instruments);
  const base = `${observation}\n\n${interpretation}`;
  let xPost = tags ? `${tags}\n\n${base}\n\n${takeaway}` : `${base}\n\n${takeaway}`;
  if (xPost.length > X_MAX) {
    xPost = tags ? `${tags}\n\n${base}` : base;
  }
  xPost = trimToLimit(xPost, X_MAX);

  return {
    headline,
    observation,
    interpretation,
    takeaway,
    cta,
    versions: {
      institutional,
      provocative: `${provocative} ${cta}`.trim(),
      educational: `${educational} ${cta}`.trim(),
    },
    xPost,
  };
}
