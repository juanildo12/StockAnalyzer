export type AlgoBreakoutDirection = 'bullish' | 'bearish' | 'neutral';

export interface AlgoBreakoutInfo {
  type: 'breakout' | 'breakdown';
  level: number;
  distancePct: number;
  status: 'near' | 'confirmed';
}

export interface AlgoBreakoutLevels {
  resistance: number;
  support: number;
}

export interface AlgoBreakoutInput {
  price: number;
  changePercent: number;
  levels: AlgoBreakoutLevels;
  closes: number[];
  pattern: string;
}

export interface AlgoBreakoutResult {
  direction: AlgoBreakoutDirection;
  breakout: AlgoBreakoutInfo | null;
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function directionFromChange(changePercent: number): AlgoBreakoutDirection {
  if (changePercent > 0.15) return 'bullish';
  if (changePercent < -0.15) return 'bearish';
  return 'neutral';
}

export function describeAlgoBreakout(input: AlgoBreakoutInput): AlgoBreakoutResult {
  const { price, changePercent, levels, closes, pattern } = input;
  if (!Number.isFinite(price) || price <= 0) {
    return { direction: directionFromChange(changePercent), breakout: null };
  }

  const recent = closes.slice(0, -1).slice(-20);
  const consolidationHigh = recent.length > 0 ? Math.max(...recent) : levels.resistance;
  const consolidationLow = recent.length > 0 ? Math.min(...recent) : levels.support;
  const upConfirmed = price > consolidationHigh;
  const downConfirmed = price < consolidationLow;
  const upLevel = upConfirmed ? consolidationHigh : levels.resistance;
  const downLevel = downConfirmed ? consolidationLow : levels.support;
  const upDistance = Math.max(0, ((upLevel - price) / price) * 100);
  const downDistance = Math.max(0, ((price - downLevel) / price) * 100);

  if (pattern === 'breakout' || upConfirmed || (changePercent >= 0 && upDistance <= 5)) {
    return {
      direction: 'bullish',
      breakout: {
        type: 'breakout',
        level: round(upLevel),
        distancePct: round(upDistance),
        status: upConfirmed ? 'confirmed' : 'near',
      },
    };
  }

  if (downConfirmed || (changePercent < 0 && downDistance <= 5)) {
    return {
      direction: 'bearish',
      breakout: {
        type: 'breakdown',
        level: round(downLevel),
        distancePct: round(downDistance),
        status: downConfirmed ? 'confirmed' : 'near',
      },
    };
  }

  return { direction: directionFromChange(changePercent), breakout: null };
}
