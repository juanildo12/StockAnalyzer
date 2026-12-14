export type CompanyCatalystCategory =
  | 'filings'
  | 'legal'
  | 'earnings'
  | 'analyst'
  | 'corporate'
  | 'product'
  | 'other';

export interface CompanyNewsInput {
  headline?: string | null;
  summary?: string | null;
  source?: string | null;
  url?: string | null;
  datetime?: number | null;
  sentiment?: string | null;
  related?: string | null;
}

export interface CompanyCatalyst {
  id: string;
  date: string;
  time: number;
  title: string;
  summary: string;
  source: string;
  url: string;
  category: CompanyCatalystCategory;
  categoryLabel: string;
  emoji: string;
  importance: number;
  impact: 'alto' | 'medio' | 'bajo';
  sentiment?: string;
}

interface CategoryRule {
  id: CompanyCatalystCategory;
  label: string;
  emoji: string;
  weight: number;
  patterns: RegExp[];
}

// El orden importa: el primer grupo que coincide gana.
const RULES: CategoryRule[] = [
  {
    id: 'filings',
    label: 'SEC / Filing',
    emoji: '📄',
    weight: 24,
    patterns: [
      /\b10-[qk]\b/i,
      /\b8-k\b/i,
      /\bsec filing\b/i,
      /\bfiles?\b[^.]{0,30}\b(?:10-[qk]|8-k|annual report|quarterly report|proxy|s-1)\b/i,
      /\b(?:annual|quarterly) report\b/i,
      /\bproxy statement\b/i,
      /\bform 4\b/i,
      /\b13f\b/i,
    ],
  },
  {
    id: 'legal',
    label: 'Legal / Regulatorio',
    emoji: '⚖️',
    weight: 26,
    patterns: [
      /\blawsuit\b/i,
      /\bclass action\b/i,
      /\bprobe\b/i,
      /\binvestigation\b/i,
      /\bantitrust\b/i,
      /\bsubpoena\b/i,
      /\bsettlement\b/i,
      /\bpenalt(?:y|ies)\b/i,
      /\bfined\b/i,
      /\bfine of\b/i,
      /\bhearing\b/i,
      /\bcongress\b/i,
      /\bsenate\b/i,
      /\bhouse intelligence\b/i,
      /\bregulator[sy]?\b/i,
      /\b(?:ftc|doj|sec)\b/i,
      /\bcourt\b/i,
      /\bjudge\b/i,
      /\bpatent (?:suit|dispute)\b/i,
    ],
  },
  {
    id: 'earnings',
    label: 'Resultados',
    emoji: '📊',
    weight: 20,
    patterns: [
      /\bearnings\b/i,
      /\bquarterly results\b/i,
      /\bq[1-4]\b[^.]{0,20}\bresults\b/i,
      /\brevenue\b/i,
      /\beps\b/i,
      /\bprofit\b/i,
      /\b(?:beats?|misses?)\b[^.]{0,20}\bestimates?\b/i,
      /\bguidance\b/i,
      /\boutlook\b/i,
      /\bforecast\b/i,
      /\bpreliminary results\b/i,
      /\bpreannounce/i,
    ],
  },
  {
    id: 'analyst',
    label: 'Analistas',
    emoji: '🎯',
    weight: 12,
    patterns: [
      /\bupgrade[sd]?\b/i,
      /\bdowngrade[sd]?\b/i,
      /\bprice target\b/i,
      /\binitiates? coverage\b/i,
      /\brating\b/i,
      /\boutperform\b/i,
      /\boverweight\b/i,
      /\bunderweight\b/i,
    ],
  },
  {
    id: 'corporate',
    label: 'Corporativo',
    emoji: '🏢',
    weight: 16,
    patterns: [
      /\bacquisition\b/i,
      /\bmerger\b/i,
      /\bbuyout\b/i,
      /\bdeal\b/i,
      /\bpartnership\b/i,
      /\bcontract\b/i,
      /\border\b[^.]{0,20}\b(?:win|award|worth|billion|million)\b/i,
      /\bwins?\b[^.]{0,20}\b(?:contract|order|deal|bid)\b/i,
      /\bceo\b/i,
      /\bcfo\b/i,
      /\b(?:steps? down|resigns?|resignation)\b/i,
      /\blayoffs?\b/i,
      /\brestructur/i,
      /\bbuyback\b/i,
      /\bdividend\b/i,
      /\bsplit\b/i,
      /\bspin-?off\b/i,
    ],
  },
  {
    id: 'product',
    label: 'Producto / FDA',
    emoji: '🚀',
    weight: 14,
    patterns: [
      /\blaunch(?:es|ed)?\b/i,
      /\bunveil(?:s|ed)?\b/i,
      /\brelease[sd]?\b/i,
      /\bnew product\b/i,
      /\bfda\b/i,
      /\bapprov(?:al|ed|es)\b/i,
      /\bclinical\b/i,
      /\btrial data\b/i,
      /\bchip\b/i,
      /\bgpu\b/i,
      /\bai model\b/i,
    ],
  },
];

const HIGH_IMPACT = [
  /\bbankruptcy\b/i,
  /\bfraud\b/i,
  /\bscandal\b/i,
  /\bhack(?:ed|ing)?\b/i,
  /\bdata breach\b/i,
  /\brecall\b/i,
  /\bguidance (?:cut|raise[sd]?)\b/i,
  /\b(?:probe|investigation|subpoena)\b/i,
  /\bceo\b[^.]{0,20}\b(?:resign|steps? down|departs?)\b/i,
  /\b(?:acquisition|merger|buyout)\b/i,
  /\bfda approval\b/i,
  /\bcontract win\b/i,
  /\bdelayed\b[^.]{0,20}\b(?:10-[qk]|8-k)\b/i,
  /\bhearing\b/i,
  /\bcongress\b/i,
];

const MAJOR_SYMBOLS = new Set([
  'AAPL', 'MSFT', 'NVDA', 'GOOGL', 'GOOG', 'AMZN', 'META', 'TSLA', 'AVGO', 'AMD',
  'NFLX', 'CRM', 'ORCL', 'PLTR', 'ADBE', 'QCOM', 'MU', 'UBER', 'COIN', 'SHOP',
  'DIS', 'NKE', 'JPM', 'GS', 'V', 'MA', 'LLY', 'UNH', 'BA', 'XOM', 'CAT', 'MRVL',
]);

const CATEGORY_FALLBACK: Omit<CategoryRule, 'patterns'> = {
  id: 'other',
  label: 'Noticia',
  emoji: '📰',
  weight: 0,
};

function decodeEntities(text: string): string {
  return text
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ');
}

export function cleanNewsText(input?: string | null, maxLen = 0): string {
  if (!input) return '';
  const text = decodeEntities(String(input))
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (maxLen > 0 && text.length > maxLen) return `${text.slice(0, maxLen - 1).trimEnd()}…`;
  return text;
}

function classify(text: string): CategoryRule {
  for (const rule of RULES) {
    if (rule.patterns.some((re) => re.test(text))) return rule;
  }
  return { ...CATEGORY_FALLBACK, patterns: [] };
}

/** Día de mercado (ET) en formato YYYY-MM-DD; evita que noticias de la tarde ET caigan al día siguiente UTC. */
export function marketDay(ms: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date(ms));
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

function utcDayNumber(ms: number): number {
  return Math.floor(ms / 86_400_000);
}

function recencyBonus(time: number, now: number): number {
  if (!time || !Number.isFinite(time)) return 0;
  const days = utcDayNumber(now) - utcDayNumber(time);
  if (days <= 0) return 9;
  if (days === 1) return 5;
  if (days <= 3) return 2;
  return 0;
}

export function scoreCompanyCatalyst(
  text: string,
  opts: { time?: number; now?: number; symbol?: string; headline?: string } = {},
): { importance: number; impact: 'alto' | 'medio' | 'bajo'; category: CategoryRule } {
  const headlineRule = opts.headline ? classify(opts.headline) : null;
  const rule = headlineRule && headlineRule.id !== 'other' ? headlineRule : classify(text);
  const highHits = HIGH_IMPACT.reduce((acc, re) => acc + (re.test(text) ? 1 : 0), 0);
  const now = opts.now ?? Date.now();
  const isMajor = opts.symbol ? MAJOR_SYMBOLS.has(opts.symbol.toUpperCase()) : false;
  let score = 34 + rule.weight + Math.min(18, highHits * 6) + recencyBonus(opts.time ?? 0, now);
  if (isMajor) score += 5;
  score = Math.max(20, Math.min(95, Math.round(score)));
  const impact: 'alto' | 'medio' | 'bajo' = score >= 75 ? 'alto' : score >= 55 ? 'medio' : 'bajo';
  return { importance: score, impact, category: rule };
}

function dedupeKey(title: string): string {
  return title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .slice(0, 90);
}

/**
 * Convierte titulares de noticias en catalizadores de empresa puntuados.
 * Puro y determinista (salvo `now`). Ordena por importancia y luego por fecha,
 * y elimina duplicados.
 */
export function buildCompanyCatalysts(
  news: CompanyNewsInput[] | null | undefined,
  symbol?: string,
  opts: { now?: number; limit?: number } = {},
): CompanyCatalyst[] {
  const now = opts.now ?? Date.now();
  const limit = Math.max(1, Math.min(opts.limit ?? 8, 20));
  if (!Array.isArray(news) || news.length === 0) return [];

  const seen = new Set<string>();
  const out: CompanyCatalyst[] = [];

  for (const item of news) {
    const title = cleanNewsText(item?.headline, 200);
    if (!title) continue;
    const key = dedupeKey(title);
    if (!key || seen.has(key)) continue;
    seen.add(key);

    const time = Number.isFinite(item?.datetime) && item?.datetime ? Number(item.datetime) * 1000 : now;
    const text = `${title} ${cleanNewsText(item?.summary, 300)}`;
    const { importance, impact, category } = scoreCompanyCatalyst(text, { time, now, symbol, headline: title });

    out.push({
      id: String(item?.url || key),
      date: marketDay(time),
      time: Math.floor(time / 1000),
      title,
      summary: cleanNewsText(item?.summary, 240),
      source: cleanNewsText(item?.source, 60) || 'Noticias',
      url: String(item?.url || ''),
      category: category.id,
      categoryLabel: category.label,
      emoji: category.emoji,
      importance,
      impact,
      sentiment: item?.sentiment || undefined,
    });
  }

  // Relevancia primero (importancia ya incluye recencia), luego lo más reciente.
  out.sort((a, b) => b.importance - a.importance || b.time - a.time);

  // Diversidad: evita que un solo evento (p. ej. varias notas del mismo hearing)
  // ocupe toda la lista. Primera pasada con tope por categoría; segunda rellena.
  const MAX_PER_CATEGORY = 3;
  const perCategory: Record<string, number> = {};
  const picked: CompanyCatalyst[] = [];
  const pickedIds = new Set<string>();
  for (const c of out) {
    if (picked.length >= limit) break;
    const cap = c.category === 'other' ? 2 : MAX_PER_CATEGORY;
    const used = perCategory[c.category] || 0;
    if (used >= cap) continue;
    perCategory[c.category] = used + 1;
    picked.push(c);
    pickedIds.add(c.id);
  }
  for (const c of out) {
    if (picked.length >= limit) break;
    if (pickedIds.has(c.id)) continue;
    picked.push(c);
    pickedIds.add(c.id);
  }
  picked.sort((a, b) => b.importance - a.importance || b.time - a.time);
  return picked.slice(0, limit);
}
