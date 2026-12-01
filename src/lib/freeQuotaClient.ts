import type { FreeQuotaBucketKey } from './freeLimits';

export const FREE_QUOTA_UPDATED_EVENT = 'prospector:free-quota-updated';
export const FREE_QUOTA_EXCEEDED_EVENT = 'prospector:free-quota-exceeded';

export interface FreeQuotaBucket {
  used: number;
  limit: number;
  remaining: number;
}

export interface FreeQuotaSnapshot {
  plan: string;
  day: string;
  available: boolean;
  unlimited: boolean;
  buckets: Partial<Record<FreeQuotaBucketKey, FreeQuotaBucket>>;
}

export interface FreeQuotaExceededDetail {
  message?: string;
  limit?: number;
  label?: string;
  upgradeUrl?: string;
}

export async function fetchFreeQuota(): Promise<FreeQuotaSnapshot | null> {
  try {
    const res = await fetch('/api/free-quota', { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as FreeQuotaSnapshot;
  } catch {
    return null;
  }
}

export function requestFreeQuotaRefresh(): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new Event(FREE_QUOTA_UPDATED_EVENT));
}

export function handleFreeQuotaResponse(res: Response, data?: any): boolean {
  if (typeof window === 'undefined') return false;

  if (res.headers.get('X-Free-Quota-Limit')) {
    requestFreeQuotaRefresh();
  }

  if (res.status !== 429) return false;

  const detail: FreeQuotaExceededDetail = {
    message: data?.message || data?.error,
    limit: typeof data?.limit === 'number' ? data.limit : undefined,
    label: data?.label,
    upgradeUrl: data?.upgradeUrl || '/settings/billing',
  };

  window.dispatchEvent(new CustomEvent(FREE_QUOTA_EXCEEDED_EVENT, { detail }));
  requestFreeQuotaRefresh();
  return true;
}
