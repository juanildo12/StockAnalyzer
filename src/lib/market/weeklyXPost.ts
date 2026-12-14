import { etClock, isInXPostWindow } from './etClock';
import type { WeeklySummaryResult } from './weeklySummary';

export const WEEKLY_X_POST_URL = 'https://stock-analyzer-new.vercel.app/?utm_source=x&utm_campaign=weekly';

const EVENT_LABELS: Record<string, string> = {
  'Interest Rate': 'decisión de tipos',
  'Fed Interest Rate Decision': 'decisión de la Fed',
  'Fed Press Conference': 'rueda de prensa Fed',
  'Core Inflation Rate MoM': 'IPC subyacente',
  'Core Inflation Rate YoY': 'IPC subyacente interanual',
  'Inflation Rate MoM': 'IPC',
  'Inflation Rate YoY': 'IPC interanual',
  'Existing Home Sales': 'ventas de vivienda',
  'Non Farm Payrolls': 'empleo (NFP)',
  'GDP Growth Rate': 'PIB',
  'Unemployment Rate': 'desempleo',
};

const PREFERRED_EVENTS = [
  'decisión de tipos', 'decisión de la Fed', 'IPC subyacente', 'IPC',
  'IPC interanual', 'IPC subyacente interanual', 'empleo (NFP)', 'PIB',
  'desempleo', 'ventas de vivienda',
];

function pct(n: number | null | undefined): string | null {
  if (n == null || !Number.isFinite(n)) return null;
  return `${n > 0 ? '+' : ''}${n.toFixed(1)}%`;
}

function short(text: string, max = 26): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : `${clean.slice(0, max - 1).trimEnd()}…`;
}

function eventLabel(title: string): string {
  if (title.startsWith('Resultados de ')) return title.slice('Resultados de '.length);
  return EVENT_LABELS[title] || title;
}

function weeklyBiasWord(bias: string | null | undefined): string {
  if (bias === 'bullish') return 'alcista';
  if (bias === 'bearish') return 'bajista';
  return 'mixta';
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  const last = names[names.length - 1];
  const head = names.slice(0, -1).join(', ');
  const conj = /^(i|hi)/i.test(last) ? 'e' : 'y';
  return `${head} ${conj} ${last}`;
}

export function isWeeklyXPostWindow(date = new Date()): boolean {
  const { weekday, hour } = etClock(date);
  const isWeekendOrFriday = weekday === 'Fri' || weekday === 'Sat' || weekday === 'Sun';
  return isWeekendOrFriday && isInXPostWindow(hour);
}

export function buildWeeklyXPost(data: WeeklySummaryResult): string {
  const spy = data.indices.find((i) => i.symbol === 'SPY');
  const qqq = data.indices.find((i) => i.symbol === 'QQQ');
  const returns = [
    spy && pct(spy.weeklyReturnPct) ? `SPY ${pct(spy.weeklyReturnPct)}` : null,
    qqq && pct(qqq.weeklyReturnPct) ? `QQQ ${pct(qqq.weeklyReturnPct)}` : null,
  ].filter(Boolean) as string[];
  const returnsText = returns.length > 0 ? `${returns.join(' y ')}.` : '';

  const pulse = data.pulse?.score != null
    ? `Market Pulse: ${Math.round(data.pulse.score)}/100${data.pulse.zone ? ` (${data.pulse.zone})` : ''}.`
    : null;

  const candidates = Array.from(new Set(
    data.events
      .filter((event) => event.importance >= 68)
      .map((event) => short(eventLabel(event.title), 26)),
  ));
  const eventNames = [
    ...PREFERRED_EVENTS.filter((label) => candidates.includes(label)),
    ...candidates.filter((label) => !PREFERRED_EVENTS.includes(label)),
  ].slice(0, 2);

  const compose = (names: string[]) => {
    const agenda = names.length ? joinNames(names) : `${data.events.length} catalizadores`;
    const returnsIn = returns.length > 0 ? ` (${returns.join(', ')})` : '';
    const open = `Semana ${weeklyBiasWord(data.outlook?.bias)}${returnsIn}`;
    const hook = data.events.length > 0
      ? `${open}, pero la próxima llega con ${agenda}.`
      : `${open}.`;
    const parts = [hook];
    if (pulse) parts.push(pulse);
    parts.push(`Mira el calendario y el resumen gratis: ${WEEKLY_X_POST_URL}`);
    return `${parts.join(' ')}\n\n#bolsa #SP500 #inversión`;
  };

  let names = eventNames;
  let post = compose(names);
  while (post.length > 280 && names.length > 0) {
    names = names.slice(0, -1);
    post = compose(names);
  }
  if (post.length > 280) post = compose([]);
  return post.length > 280 ? `${post.slice(0, 279)}…` : post;
}
