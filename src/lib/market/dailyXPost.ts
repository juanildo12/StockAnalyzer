import { etClock, isInXPostWindow, X_POST_WINDOW_START_HOUR } from './etClock';
import { buildNarrative, type DailyEvent, type DailySummaryResult } from './dailySummary';

export const DAILY_X_POST_URL = 'https://stock-analyzer-new.vercel.app/?utm_source=x&utm_campaign=daily';

const EVENT_LABELS: Record<string, string> = {
  'Interest Rate': 'rate decision',
  'Fed Interest Rate Decision': 'Fed decision',
  'Fed Press Conference': 'Fed presser',
  'Core Inflation Rate MoM': 'core CPI',
  'Core Inflation Rate YoY': 'core CPI YoY',
  'Inflation Rate MoM': 'CPI',
  'Inflation Rate YoY': 'CPI YoY',
  'Existing Home Sales': 'home sales',
  'Non Farm Payrolls': 'jobs (NFP)',
  'GDP Growth Rate': 'GDP',
  'Unemployment Rate': 'unemployment',
};

const PREFERRED_EVENTS = [
  'rate decision', 'Fed decision', 'core CPI', 'CPI',
  'CPI YoY', 'core CPI YoY', 'jobs (NFP)', 'GDP',
  'unemployment', 'home sales',
];

const ET_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function short(text: string, max = 26): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}

function eventLabel(event: DailyEvent): string {
  if (event.title.startsWith('Resultados de ')) return event.title.slice('Resultados de '.length);
  if (event.title.startsWith('IPO: ')) return event.title.slice('IPO: '.length);
  return EVENT_LABELS[event.title] || event.title;
}

function biasWord(bias: string | null | undefined): string {
  if (bias === 'bullish') return 'higher';
  if (bias === 'bearish') return 'lower';
  return 'mixed';
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  const last = names[names.length - 1];
  const head = names.slice(0, -1).join(', ');
  return `${head} and ${last}`;
}

export type DailyXPostStatus = 'weekend' | 'pre' | 'open' | 'post';

export function dailyXPostStatus(date = new Date()): DailyXPostStatus {
  const { weekday, hour } = etClock(date);
  const isWeekday = ET_WEEKDAYS.includes(weekday) && weekday !== 'Sun' && weekday !== 'Sat';
  if (!isWeekday) return 'weekend';
  if (hour < X_POST_WINDOW_START_HOUR) return 'pre';
  if (isInXPostWindow(hour)) return 'open';
  return 'post';
}

export function isDailyXPostWindow(date = new Date()): boolean {
  return dailyXPostStatus(date) === 'open';
}

const CASHTAGS = '$SPY $QQQ $NVDA $SPCX $ANT $ONDS';
const X_POST_SUFFIX = `\n\nDetails: ${DAILY_X_POST_URL}\n${CASHTAGS}`;

function fitInsightPost(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  const maxBody = 280 - X_POST_SUFFIX.length;
  const body = clean.length > maxBody
    ? `${clean.slice(0, Math.max(0, maxBody - 1)).trimEnd()}…`
    : clean;
  return `${body}${X_POST_SUFFIX}`;
}

export function buildDailyInsightXPost(text: string): string {
  return fitInsightPost(text);
}

export function buildDailyXPost(data: DailySummaryResult, seed?: number): string {
  const generated = seed != null
    ? buildNarrative(
        data.indices,
        data.pulse,
        data.newsSentiment,
        data.outlook?.score ?? 0,
        data.outlook?.bias ?? 'neutral',
        seed,
      )
    : '';
  const insight = (generated || data.outlook?.narrative || data.outlook?.insights?.[0]?.text || '').replace(/\s+/g, ' ').trim();
  if (insight) return fitInsightPost(insight);

  const candidates = Array.from(new Set(
    data.events
      .filter(event => event.importance >= 68)
      .map(event => short(eventLabel(event), 26)),
  ));
  const eventNames = [
    ...PREFERRED_EVENTS.filter(label => candidates.includes(label)),
    ...candidates.filter(label => !PREFERRED_EVENTS.includes(label)),
  ].slice(0, 2);

  const fallback = data.events.length > 0
    ? `The market closed ${biasWord(data.outlook?.bias)}, but the agenda brings ${
        eventNames.length ? joinNames(eventNames) : `${data.events.length} catalysts`
      }.`
    : `The market closed ${biasWord(data.outlook?.bias)}.`;
  return fitInsightPost(fallback);
}
