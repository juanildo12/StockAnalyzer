import type { DailySummaryResult } from './dailySummary';

export interface DailySummaryResponse extends DailySummaryResult {
  source: string;
  updatedAt: string;
  cached?: boolean;
  error?: string;
}
