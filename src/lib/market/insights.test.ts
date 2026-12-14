import { describe, expect, it } from 'vitest';
import {
  analyzeMarket,
  type BarSeries,
  type MarketSnapshot,
  type OptionsSnapshot,
  type QuoteLite,
  type SectorGroup,
} from './insights';

function businessDates(n: number, start = '2026-06-01'): string[] {
  const out: string[] = [];
  const d = new Date(start + 'T00:00:00Z');
  while (out.length < n) {
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) out.push(d.toISOString().slice(0, 10));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

/** Serie con las dos últimas cierres exactos (para controlar el retorno 1d). */
function series(symbol: string, prev: number, last: number, n = 60, slope = 0.0008): BarSeries {
  const dates = businessDates(n);
  const start = prev / Math.pow(1 + slope, n - 2);
  const closes: number[] = [];
  for (let i = 0; i < n - 1; i++) closes.push(start * Math.pow(1 + slope, i));
  closes.push(last);
  return {
    symbol,
    name: symbol,
    bars: closes.map((c, i) => ({
      date: dates[i],
      open: c,
      high: c * 1.002,
      low: c * 0.998,
      close: c,
      volume: 1_000_000,
    })),
  };
}

function flatSeries(symbol: string, price: number, n = 60): BarSeries {
  const dates = businessDates(n);
  return {
    symbol,
    name: symbol,
    bars: dates.map(date => ({ date, open: price, high: price, low: price, close: price, volume: 1_000_000 })),
  };
}

function sector(symbol: string, prev: number, last: number, group: SectorGroup): BarSeries {
  const s = series(symbol, prev, last);
  return { ...s, name: symbol, group };
}

function quotes(changes: number[]): QuoteLite[] {
  return changes.map((changePct, i) => ({
    symbol: `Q${i}`,
    changePct,
    price: 100 + i,
    previousClose: 100 + i - changePct,
  }));
}

function options(overrides: Partial<OptionsSnapshot> = {}): OptionsSnapshot {
  return {
    symbol: 'SPY',
    spot: 600,
    pcrVolume: {
      ratio: 0.9, putTotal: 900, callTotal: 1000, basis: 'volume',
      denominatorZero: false, empty: false, incomplete: false,
    },
    pcrOi: {
      ratio: 0.95, putTotal: 950, callTotal: 1000, basis: 'openInterest',
      denominatorZero: false, empty: false, incomplete: false,
    },
    gamma: {
      regime: 'positive', callWall: 620, putWall: 580, netWall: 620, gammaFlip: 595,
      spotVsFlipPct: 0.8, distCallWallPct: 3.3, distPutWallPct: -3.3, distFlipPct: -0.8,
      totalNetGex: 1_000_000_000, totalCallGex: 2_000_000_000, totalPutGex: -1_000_000_000,
      totalOi: 100_000, netGexNorm: 10, gex: [], byExpiry: [], scope: 'all',
      expirationsIncluded: ['2026-12-18'],
    },
    skew: {
      regime: 'neutral', riskReversal25: -0.02, putCallIvDiff: 0.02,
      atmIv: 0.2, putSkew: 0.01, callSkew: -0.01,
    },
    realizedVol20: 0.2,
    asOf: '2026-12-04',
    expirations: ['2026-12-18'],
    ...overrides,
  };
}

function snapshot(overrides: Partial<MarketSnapshot> = {}): MarketSnapshot {
  return {
    asOf: '2026-12-04',
    series: {
      SPY: series('SPY', 100, 99),
      QQQ: series('QQQ', 100, 98.4),
      IWM: series('IWM', 100, 98.8),
      RSP: series('RSP', 100, 99.2),
    },
    sectors: [],
    quotes: quotes([1, -1, 0.5, -0.5, 1, -1, 0.3, -0.3, 0.8, -0.8, 0.2, -0.2]),
    options: null,
    pulse: null,
    notes: [],
    warnings: [],
    ...overrides,
  };
}

describe('analyzeMarket — detección', () => {
  it('detecta la divergencia de índices con evidencia real', () => {
    const result = analyzeMarket(snapshot());
    const insight = result.insights.find(i => i.theme === 'index-divergence');
    expect(insight).toBeTruthy();
    expect(insight!.evidence.length).toBeGreaterThanOrEqual(3);
    expect(insight!.evidence.some(e => e.label.includes('S&P'))).toBe(true);
    expect(insight!.confidence).toMatch(/high|medium|low/);
  });

  it('no inventa señales en un mercado plano sin divergencias', () => {
    const result = analyzeMarket(snapshot({
      series: {
        SPY: flatSeries('SPY', 100),
        QQQ: flatSeries('QQQ', 100),
        IWM: flatSeries('IWM', 100),
        RSP: flatSeries('RSP', 100),
      },
      quotes: quotes(new Array(12).fill(0)),
    }));
    expect(result.insights.length).toBe(0);
    expect(result.observations.length).toBeGreaterThan(0);
  });

  it('detecta divergencia de amplitud (índice arriba, acciones abajo)', () => {
    const result = analyzeMarket(snapshot({
      series: {
        SPY: series('SPY', 100, 101),
        QQQ: series('QQQ', 100, 100.8),
        IWM: series('IWM', 100, 100.5),
        RSP: series('RSP', 100, 99.5),
      },
      quotes: quotes([-1, -0.8, -0.6, -0.4, -0.2, 0.1, -0.5, -0.3, -0.7, -0.9, 0.2, -0.1]),
    }));
    const insight = result.insights.find(i => i.theme === 'breadth-divergence');
    expect(insight).toBeTruthy();
    expect(insight!.dimension).toBe('breadth');
  });

  it('detecta rotación sectorial cuando el spread supera 1pp', () => {
    const result = analyzeMarket(snapshot({
      sectors: [
        sector('XLK', 100, 102, 'growth'),
        sector('XLE', 100, 98.5, 'cyclical'),
        sector('XLF', 100, 99.5, 'cyclical'),
        sector('XLP', 100, 99, 'defensive'),
        sector('XLU', 100, 100.2, 'defensive'),
      ],
    }));
    const insight = result.insights.find(i => i.theme === 'sector-rotation');
    expect(insight).toBeTruthy();
    expect(insight!.instruments).toContain('XLK');
  });

  it('detecta posicionamiento de opciones y añade las limitaciones de GEX', () => {
    const result = analyzeMarket(snapshot({
      options: options({
        pcrVolume: {
          ratio: 1.35, putTotal: 1350, callTotal: 1000, basis: 'volume',
          denominatorZero: false, empty: false, incomplete: false,
        },
        gamma: {
          ...options().gamma,
          regime: 'negative',
          totalNetGex: -1_500_000_000,
          gammaFlip: 610,
        },
      }),
    }));
    const insight = result.insights.find(i => i.theme === 'options-positioning');
    expect(insight).toBeTruthy();
    expect(insight!.limitations.join(' ')).toMatch(/dealer/i);
  });

  it('baja la calidad de datos y avisa cuando faltan fuentes', () => {
    const rich = analyzeMarket(snapshot({ options: options(), pulse: { score: 55, zone: 'neutral', pUp5d: 60, baselinePUp: 58, edgePp: 2 } }));
    const poor = analyzeMarket(snapshot({
      series: {},
      quotes: [],
      sectors: [],
      options: null,
      pulse: null,
      warnings: ['Sin SPY'],
    }));
    expect(poor.dataQuality).toBeLessThan(rich.dataQuality);
    expect(poor.dataQualityLabel).not.toBe('good');
  });
});

describe('analyzeMarket — contenido', () => {
  it('genera versiones editoriales distintas y un CTA', () => {
    const result = analyzeMarket(snapshot());
    const insight = result.insights[0];
    expect(insight).toBeTruthy();
    const texts = new Set(insight.versions.map(v => v.text));
    expect(texts.size).toBeGreaterThanOrEqual(2);
    expect(insight.cta.length).toBeGreaterThan(0);
  });

  it('mantiene el post de X dentro de 280 caracteres y con cashtags', () => {
    const result = analyzeMarket(snapshot({ options: options() }));
    for (const insight of result.insights) {
      expect(insight.xPost.length).toBeLessThanOrEqual(280);
      expect(insight.xPost).toContain('$');
    }
  });

  it('es determinista con la misma semilla', () => {
    const a = analyzeMarket(snapshot(), { seed: 42 });
    const b = analyzeMarket(snapshot(), { seed: 42 });
    expect(a.insights.map(i => i.xPost)).toEqual(b.insights.map(i => i.xPost));
  });

  it('cambia la redacción con semillas distintas', () => {
    const posts = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const r = analyzeMarket(snapshot({ options: options() }), { seed });
      posts.add(r.insights[0]?.xPost ?? '');
    }
    expect(posts.size).toBeGreaterThan(1);
  });

  it('ordena por significancia y respeta maxInsights', () => {
    const result = analyzeMarket(snapshot({ options: options() }), { maxInsights: 1 });
    expect(result.insights.length).toBeLessThanOrEqual(1);
    if (result.insights.length === 1) expect(result.topInsightId).toBe(result.insights[0].id);
  });

  it('incluye el disclaimer global en cada insight', () => {
    const result = analyzeMarket(snapshot({ options: options() }));
    for (const insight of result.insights) {
      expect(insight.limitations.some(l => /not investment advice/i.test(l))).toBe(true);
    }
  });
});
