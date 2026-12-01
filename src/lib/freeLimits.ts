export const FREE_DAILY_LIMITS = {
  analysis: 5,
  screener: 5,
  briefing: 5,
  tradePicks: 5,
  advanced: 3,
} as const;

export type FreeQuotaBucketKey = keyof typeof FREE_DAILY_LIMITS;

export const FREE_QUOTA_LABELS: Record<FreeQuotaBucketKey, string> = {
  analysis: 'Análisis',
  screener: 'Screener',
  briefing: 'Briefing',
  tradePicks: 'Picks',
  advanced: 'Avanzado',
};

export interface FreeQuotaRule {
  bucket: keyof typeof FREE_DAILY_LIMITS;
  prefix: string;
  limit: number;
  label: string;
}

export const FREE_QUOTA_ROUTES: FreeQuotaRule[] = [
  { bucket: 'analysis', prefix: '/api/stock', limit: FREE_DAILY_LIMITS.analysis, label: 'análisis' },
  { bucket: 'screener', prefix: '/api/screener', limit: FREE_DAILY_LIMITS.screener, label: 'screeners' },
  { bucket: 'briefing', prefix: '/api/morning-briefing', limit: FREE_DAILY_LIMITS.briefing, label: 'briefings' },
  { bucket: 'tradePicks', prefix: '/api/trade-picks/scan', limit: FREE_DAILY_LIMITS.tradePicks, label: 'trade picks' },
];

export function matchFreeQuota(pathname: string): FreeQuotaRule | null {
  return (
    FREE_QUOTA_ROUTES.find(
      (rule) => pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`)
    ) ?? null
  );
}

export const FREE_ADVANCED_PREFIXES = [
  '/api/v1/ai',
  '/api/v1/backtest',
  '/api/v1/signals',
  '/api/v1/options',
  '/api/v1/options-chain',
  '/api/v1/options-screener',
  '/api/v1/screener',
  '/api/v1/morning-briefing',
  '/api/ai-coach',
  '/api/backtest',
  '/api/options',
  '/api/options-sim',
  '/api/options-screener',
  '/api/gamma-screener',
] as const;

export function matchAdvancedFreeQuota(
  pathname: string,
  searchParams?: Pick<URLSearchParams, 'has' | 'get'>
): FreeQuotaRule | null {
  const prefix = FREE_ADVANCED_PREFIXES.find(
    (route) => pathname === route || pathname.startsWith(`${route}/`)
  );
  if (!prefix) return null;
  if (
    prefix === '/api/gamma-screener'
    && searchParams?.has('symbols')
    && searchParams.get('limit') === '1'
  ) return null;
  return {
    bucket: 'advanced',
    prefix,
    limit: FREE_DAILY_LIMITS.advanced,
    label: 'consultas avanzadas',
  };
}

export function freeQuotaDay(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function freeQuotaKey(userId: string, day: string, bucket: string): string {
  return `free-quota:${userId}:${day}:${bucket}`;
}

export const FREE_QUOTA_TTL_SECONDS = 2 * 24 * 60 * 60;
