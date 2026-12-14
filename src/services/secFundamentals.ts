import { cacheGet, cacheSet } from '@/src/lib/cache';

const DAY_MS = 24 * 60 * 60 * 1000;
const SEC_TICKERS_URL = 'https://www.sec.gov/files/company_tickers.json';
const SEC_FACTS_URL = (cik: string) =>
  `https://data.sec.gov/api/xbrl/companyfacts/CIK${cik.padStart(10, '0')}.json`;
const SEC_EDGAR_SEARCH_URL = (symbol: string) =>
  `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${encodeURIComponent(symbol)}&type=10-K&count=1`;

const SEC_USER_AGENT =
  process.env.SEC_USER_AGENT ||
  'StockAnalyzer/1.0 (research; contact@stock-analyzer-new.vercel.app)';

const TICKERS_TTL_SECONDS = 7 * 24 * 60 * 60;
const FUNDAMENTALS_TTL_SECONDS = 7 * 24 * 60 * 60;
const CIK_TTL_SECONDS = 30 * 24 * 60 * 60;
const MEMO_TTL_MS = 6 * 60 * 60 * 1000;

const REVENUE_TAGS = [
  'Revenues',
  'RevenueFromContractWithCustomerExcludingAssessedTax',
  'RevenueFromContractWithCustomerIncludingAssessedTax',
  'SalesRevenueNet',
  'SalesRevenueGoodsNet',
  'RevenuesNetOfInterestExpense',
  'RegulatedAndUnregulatedOperatingRevenue',
];

const EPS_TAGS = ['EarningsPerShareDiluted', 'EarningsPerShareBasic'];
const SHARES_TAGS = [
  'WeightedAverageNumberOfDilutedSharesOutstanding',
  'WeightedAverageNumberOfSharesOutstandingBasic',
];

export interface SecQuarterFact {
  date: string;
  revenue: number | null;
  eps: number | null;
  shares: number | null;
  fiscalYear: number | null;
  fiscalQuarter: number | null;
  filed: string | null;
}

export interface SecAnnualFact {
  date: string;
  fiscalYear: number | null;
  revenue: number | null;
  eps: number | null;
}

export interface SecSplit {
  date: string;
  numerator: number;
  denominator: number;
}

export interface SecFundamentals {
  cik: string;
  entityName: string;
  source: 'sec';
  quarters: SecQuarterFact[];
  annual: SecAnnualFact[];
  fetchedAt: string;
}

interface XbrlFact {
  start?: string;
  end?: string;
  val?: number;
  filed?: string;
  fy?: number;
  fp?: string;
  form?: string;
  frame?: string;
  accn?: string;
}

interface CompanyFacts {
  entityName?: string;
  facts?: Record<string, Record<string, { units?: Record<string, XbrlFact[]> }>>;
}

interface SecFactRow {
  start: string;
  end: string;
  val: number;
  filed: string;
  fy: number | null;
  fp: string | null;
  form: string | null;
  days: number;
}

interface PickedTag {
  tag: string;
  quarterly: SecFactRow[];
  annual: SecFactRow[];
}

function isoDay(value: unknown): string {
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'string' && value.length >= 10) return value.slice(0, 10);
  return '';
}

function dayMs(iso: string): number {
  return Date.parse(`${iso}T00:00:00Z`);
}

function durationDays(start: string, end: string): number {
  if (!start || !end) return 0;
  return Math.round((dayMs(end) - dayMs(start)) / DAY_MS);
}

function finite(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function isQuarterlyDays(days: number): boolean {
  return days >= 80 && days <= 100;
}

function isAnnualDays(days: number): boolean {
  return days >= 350 && days <= 380;
}

function parseFiscalQuarter(fp: unknown, days: number): number | null {
  if (typeof fp === 'string') {
    const match = /^Q([1-4])$/i.exec(fp.trim());
    if (match) return Number(match[1]);
    if (/^FY$/i.test(fp.trim()) && isQuarterlyDays(days)) return 4;
  }
  return null;
}

function parseFiscalYearEnd(value: string | null | undefined): { month: number; day: number } | null {
  if (!value) return null;
  const text = value.trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  if (iso) {
    const month = Number(iso[2]);
    const day = Number(iso[3]);
    return month >= 1 && month <= 12 && day >= 1 && day <= 31 ? { month, day } : null;
  }
  const short = /^(\d{1,2})-(\d{1,2})$/.exec(text);
  if (short) {
    const month = Number(short[1]);
    const day = Number(short[2]);
    return month >= 1 && month <= 12 && day >= 1 && day <= 31 ? { month, day } : null;
  }
  return null;
}

function fiscalInfoForDate(end: string, fiscalYearEnd: string | null | undefined): { fiscalYear: number | null; fiscalQuarter: number | null } {
  const parsed = parseFiscalYearEnd(fiscalYearEnd);
  if (!parsed) return { fiscalYear: null, fiscalQuarter: null };
  const endDate = new Date(`${end}T00:00:00Z`);
  if (Number.isNaN(endDate.getTime())) return { fiscalYear: null, fiscalQuarter: null };

  let fiscalYear = endDate.getUTCFullYear();
  let fiscalEnd = new Date(Date.UTC(fiscalYear, parsed.month - 1, parsed.day));
  const daysBeforeEnd = (endDate.getTime() - fiscalEnd.getTime()) / DAY_MS;
  if (daysBeforeEnd > 10) {
    fiscalYear += 1;
    fiscalEnd = new Date(Date.UTC(fiscalYear, parsed.month - 1, parsed.day));
  }

  const quarterEnds = [273, 182, 91, 0].map((back) => fiscalEnd.getTime() - back * DAY_MS);
  let bestQuarter = 4;
  let bestDistance = Number.POSITIVE_INFINITY;
  quarterEnds.forEach((quarterEnd, index) => {
    const distance = Math.abs(endDate.getTime() - quarterEnd);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestQuarter = index + 1;
    }
  });

  return { fiscalYear, fiscalQuarter: bestQuarter };
}

function collectTagRows(facts: CompanyFacts, tag: string, unit: string): SecFactRow[] {
  const tags = facts.facts?.['us-gaap'] ?? {};
  const entry = tags[tag];
  const values = entry?.units?.[unit];
  if (!Array.isArray(values)) return [];

  const rows: SecFactRow[] = [];
  for (const fact of values) {
    const start = isoDay(fact.start);
    const end = isoDay(fact.end);
    const val = finite(fact.val);
    if (!start || !end || val == null) continue;
    const days = durationDays(start, end);
    if (days <= 0) continue;
    rows.push({
      start,
      end,
      val,
      filed: isoDay(fact.filed) || end,
      fy: finite(fact.fy),
      fp: typeof fact.fp === 'string' ? fact.fp : null,
      form: typeof fact.form === 'string' ? fact.form : null,
      days,
    });
  }
  return rows;
}

function dedupeByEnd(rows: SecFactRow[]): SecFactRow[] {
  const byEnd = new Map<string, SecFactRow>();
  for (const row of rows) {
    const existing = byEnd.get(row.end);
    if (!existing || row.filed > existing.filed) {
      byEnd.set(row.end, row);
    }
  }
  return Array.from(byEnd.values()).sort((a, b) => dayMs(a.end) - dayMs(b.end));
}

function pickTag(facts: CompanyFacts, candidates: string[], unit: string): PickedTag | null {
  let best: PickedTag | null = null;
  for (const tag of candidates) {
    const all = collectTagRows(facts, tag, unit);
    const quarterly = dedupeByEnd(all.filter((row) => isQuarterlyDays(row.days)));
    if (!quarterly.length) continue;
    const annual = dedupeByEnd(all.filter((row) => isAnnualDays(row.days)));
    if (!best || quarterly.length > best.quarterly.length) {
      best = { tag, quarterly, annual };
    }
  }
  return best;
}

function deriveQ4(quarterly: SecFactRow[], annual: SecFactRow[], allowNegative = true): SecFactRow[] {
  const rows = [...quarterly];
  const existingEnds = new Set(rows.map((row) => row.end));

  for (const annualRow of annual) {
    if (existingEnds.has(annualRow.end)) continue;

    const recent = quarterly
      .filter((row) => row.end < annualRow.end && dayMs(annualRow.end) - dayMs(row.end) <= 300 * DAY_MS)
      .sort((a, b) => dayMs(b.end) - dayMs(a.end))
      .slice(0, 3);
    if (recent.length !== 3) continue;

    const sum = recent.reduce((total, row) => total + row.val, 0);
    const q4 = annualRow.val - sum;
    if (!Number.isFinite(q4)) continue;
    if (!allowNegative && q4 <= 0) continue;

    rows.push({
      start: new Date(dayMs(annualRow.end) - 90 * DAY_MS).toISOString().slice(0, 10),
      end: annualRow.end,
      val: q4,
      filed: annualRow.filed,
      fy: null,
      fp: null,
      form: annualRow.form,
      days: 90,
    });
    existingEnds.add(annualRow.end);
  }

  return rows.sort((a, b) => dayMs(a.end) - dayMs(b.end));
}

function rowKey(row: SecFactRow): string {
  return row.end;
}

function splitFactorAfter(date: string, splits: SecSplit[]): number {
  let factor = 1;
  for (const split of splits) {
    const splitDate = typeof split.date === 'string' ? split.date.slice(0, 10) : '';
    if (!splitDate || splitDate <= date) continue;
    const numerator = Number.isFinite(split.numerator) && split.numerator > 0 ? split.numerator : 1;
    const denominator = Number.isFinite(split.denominator) && split.denominator > 0 ? split.denominator : 1;
    factor *= denominator / numerator;
  }
  return factor;
}

function adjustEpsRows(rows: SecFactRow[], splits: SecSplit[]): SecFactRow[] {
  if (!splits.length) return rows;
  return rows.map((row) => ({
    ...row,
    val: row.val * splitFactorAfter(row.filed || row.end, splits),
  }));
}

function quarterDate(base: SecFactRow): string {
  return base.end;
}

function inferFiscalYearEnd(annual: SecFactRow[]): string | null {
  const latest = [...annual].sort((a, b) => dayMs(b.end) - dayMs(a.end))[0];
  return latest ? latest.end.slice(5) : null;
}

export function extractSecFundamentals(
  raw: CompanyFacts,
  cik = '',
  fiscalYearEnd: string | null = null,
  splits: SecSplit[] = []
): SecFundamentals | null {
  const revenue = pickTag(raw, REVENUE_TAGS, 'USD');
  const eps = pickTag(raw, EPS_TAGS, 'USD/shares');
  const shares = pickTag(raw, SHARES_TAGS, 'shares');

  if (!revenue && !eps) return null;

  const epsQuarterly = eps ? adjustEpsRows(eps.quarterly, splits) : [];
  const epsAnnual = eps ? adjustEpsRows(eps.annual, splits) : [];
  const revenueRows = revenue ? deriveQ4(revenue.quarterly, revenue.annual, false) : [];
  const epsRows = eps ? deriveQ4(epsQuarterly, epsAnnual, true) : [];
  const shareRows = shares ? shares.quarterly : [];
  const inferredFiscalYearEnd = inferFiscalYearEnd(revenue?.annual ?? eps?.annual ?? []);
  const effectiveFiscalYearEnd = parseFiscalYearEnd(fiscalYearEnd)
    ? fiscalYearEnd
    : inferredFiscalYearEnd ?? fiscalYearEnd;

  const byKey = new Map<string, SecQuarterFact>();

  const ensure = (row: SecFactRow): SecQuarterFact => {
    const key = rowKey(row);
    let point = byKey.get(key);
    if (!point) {
      point = {
        date: quarterDate(row),
        revenue: null,
        eps: null,
        shares: null,
        fiscalYear: null,
        fiscalQuarter: null,
        filed: row.filed || null,
      };
      byKey.set(key, point);
    }
    if (row.filed && (!point.filed || row.filed > point.filed)) point.filed = row.filed;
    return point;
  };

  for (const row of revenueRows) ensure(row).revenue = row.val;
  for (const row of epsRows) ensure(row).eps = row.val;
  for (const row of shareRows) ensure(row).shares = row.val;

  const quarters = Array.from(byKey.values())
    .filter((point) => point.revenue != null || point.eps != null)
    .map((point) => {
      const info = fiscalInfoForDate(point.date, effectiveFiscalYearEnd);
      return { ...point, fiscalYear: info.fiscalYear, fiscalQuarter: info.fiscalQuarter };
    })
    .sort((a, b) => dayMs(a.date) - dayMs(b.date))
    .slice(-80);

  const annualByYear = new Map<number, SecAnnualFact>();
  const putAnnual = (row: SecFactRow, kind: 'revenue' | 'eps') => {
    const fy = Number(row.end.slice(0, 4));
    if (!Number.isFinite(fy)) return;
    const existing = annualByYear.get(fy) ?? {
      date: row.end,
      fiscalYear: fy,
      revenue: null,
      eps: null,
    };
    if (kind === 'revenue') existing.revenue = row.val;
    if (kind === 'eps') existing.eps = row.val;
    if (row.end > existing.date) existing.date = row.end;
    annualByYear.set(fy, existing);
  };

  if (revenue) for (const row of revenue.annual) putAnnual(row, 'revenue');
  if (eps) for (const row of epsAnnual) putAnnual(row, 'eps');

  const annual = Array.from(annualByYear.values()).sort((a, b) => dayMs(a.date) - dayMs(b.date));
  if (!quarters.length) return null;

  return {
    cik,
    entityName: typeof raw.entityName === 'string' ? raw.entityName : '',
    source: 'sec',
    quarters,
    annual,
    fetchedAt: new Date().toISOString(),
  };
}

async function fetchWithTimeout(url: string, timeoutMs = 12000): Promise<Response | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': SEC_USER_AGENT,
        Accept: 'application/json, text/html;q=0.9, */*;q=0.8',
      },
      cache: 'no-store',
    });
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

let tickerMapCache: { map: Map<string, { cik: string; title: string }>; expires: number } | null = null;

function normalizeTickerKey(ticker: string): string {
  return ticker.trim().toUpperCase().replace(/\./g, '-');
}

async function loadTickerMap(): Promise<Map<string, { cik: string; title: string }>> {
  const now = Date.now();
  if (tickerMapCache && tickerMapCache.expires > now) return tickerMapCache.map;

  const response = await fetchWithTimeout(SEC_TICKERS_URL, 15000);
  if (!response?.ok) return tickerMapCache?.map ?? new Map();
  const json = await response.json().catch(() => null);
  const map = new Map<string, { cik: string; title: string }>();
  if (json && typeof json === 'object') {
    for (const row of Object.values(json as Record<string, unknown>)) {
      const item = row as { cik_str?: unknown; ticker?: unknown; title?: unknown };
      const ticker = typeof item.ticker === 'string' ? item.ticker : '';
      const cikNumber = typeof item.cik_str === 'number' ? item.cik_str : null;
      if (!ticker || cikNumber == null) continue;
      const cik = String(cikNumber).padStart(10, '0');
      map.set(normalizeTickerKey(ticker), {
        cik,
        title: typeof item.title === 'string' ? item.title : ticker,
      });
    }
  }

  tickerMapCache = { map, expires: now + TICKERS_TTL_SECONDS * 1000 };
  return map;
}

async function resolveCik(symbol: string): Promise<{ cik: string; title: string } | null> {
  const key = `sec:cik:v2:${symbol}`;
  const cached = await cacheGet<{ cik: string; title: string }>(key);
  if (cached?.cik) return cached;

  const map = await loadTickerMap();
  const normalized = normalizeTickerKey(symbol);
  const found = map.get(normalized) ?? map.get(symbol.toUpperCase());
  if (found) {
    await cacheSet(key, found, CIK_TTL_SECONDS);
    return found;
  }

  const response = await fetchWithTimeout(SEC_EDGAR_SEARCH_URL(symbol), 10000);
  if (!response?.ok) return null;
  const html = await response.text().catch(() => '');
  const match = /CIK=(\d{10})/.exec(html);
  if (!match) return null;
  const info = { cik: match[1], title: symbol };
  await cacheSet(key, info, CIK_TTL_SECONDS);
  return info;
}

async function fetchCompanyFacts(cik: string): Promise<CompanyFacts | null> {
  const response = await fetchWithTimeout(SEC_FACTS_URL(cik), 18000);
  if (!response?.ok) return null;
  const json = await response.json().catch(() => null);
  if (!json || typeof json !== 'object') return null;
  return json as CompanyFacts;
}

const memo = new Map<string, { data: SecFundamentals; expires: number }>();

export async function getSecFundamentals(
  symbol: string,
  fiscalYearEnd?: string | null,
  splits: SecSplit[] = []
): Promise<SecFundamentals | null> {
  const clean = symbol.trim().toUpperCase();
  if (!clean) return null;

  const splitKey = splits.length ? `${splits[splits.length - 1]?.date ?? 'x'}:${splits.length}` : 'none';
  const memoKey = `${clean}:${fiscalYearEnd ?? 'auto'}:${splitKey}`;
  const now = Date.now();
  const hit = memo.get(memoKey);
  if (hit && hit.expires > now) return hit.data;

  const cacheKey = `sec:fund:v3:${clean}:${fiscalYearEnd ?? 'auto'}:${splitKey}`;
  const cached = await cacheGet<SecFundamentals>(cacheKey);
  if (cached?.quarters?.length) {
    memo.set(memoKey, { data: cached, expires: now + MEMO_TTL_MS });
    return cached;
  }

  try {
    const info = await resolveCik(clean);
    if (!info) return null;
    const facts = await fetchCompanyFacts(info.cik);
    if (!facts) return null;
    const extracted = extractSecFundamentals(facts, info.cik, fiscalYearEnd ?? null, splits);
    if (!extracted) return null;
    const data: SecFundamentals = {
      ...extracted,
      entityName: extracted.entityName || info.title,
    };
    await cacheSet(cacheKey, data, FUNDAMENTALS_TTL_SECONDS);
    memo.set(memoKey, { data, expires: now + MEMO_TTL_MS });
    return data;
  } catch {
    return null;
  }
}

export const SEC_FUNDAMENTALS_CACHE_TTL = FUNDAMENTALS_TTL_SECONDS;
