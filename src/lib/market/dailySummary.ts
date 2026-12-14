import type { DailyClose } from './pulse';
import { etDateParts } from './weeklySummary';

export const DAILY_INDEX_SYMBOLS = ['SPY', 'QQQ', 'IWM', 'RSP'] as const;

const ET_WEEKDAYS: Record<string, string> = {
  Sun: 'domingo',
  Mon: 'lunes',
  Tue: 'martes',
  Wed: 'miércoles',
  Thu: 'jueves',
  Fri: 'viernes',
  Sat: 'sábado',
};

const MONTHS_ES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

export interface DailyIndexClose {
  symbol: string;
  close: number | null;
  prevClose: number | null;
  dayReturnPct: number | null;
  asOf: string | null;
}

export interface DailyPulse {
  score: number | null;
  zone: string | null;
  delta5d: number | null;
  pUp5d: number | null;
  ciLow: number | null;
  ciHigh: number | null;
  baselinePUp: number | null;
  edgePp: number | null;
}

export interface DailyEvent {
  iso: string;
  title: string;
  type: string;
  importance: number;
  emoji?: string;
  symbol?: string;
}

export interface DailyNewsSentiment {
  positive: number;
  negative: number;
  neutral: number;
  total: number;
  net: number;
}

export interface DailyInsight {
  tag: string;
  text: string;
}

export interface DailyOutlook {
  headline: string;
  bias: 'bullish' | 'bearish' | 'neutral';
  confidence: 'low' | 'medium' | 'high';
  score: number;
  scenarios: Array<{ label: string; text: string }>;
  risks: string[];
  watchlist: string[];
  insights?: DailyInsight[];
  narrative?: string;
}

export interface DailySummaryInput {
  asOf: Date | string | number;
  series?: Record<string, DailyClose[]>;
  indices?: DailyIndexClose[];
  pulse?: DailyPulse | null;
  events?: DailyEvent[];
  newsSentiment?: DailyNewsSentiment | null;
}

export interface DailySummaryResult {
  etDate: string;
  weekday: string;
  available: boolean;
  indices: DailyIndexClose[];
  pulse: DailyPulse | null;
  events: DailyEvent[];
  newsSentiment: DailyNewsSentiment | null;
  outlook: DailyOutlook;
  notes: string[];
  warnings: string[];
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function round(value: number, digits = 1): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

function fmtPct(value: number): string {
  return `${value > 0 ? '+' : ''}${value.toFixed(1)}%`;
}

function shortDate(iso: string): string {
  const date = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return `${date.getUTCDate()} ${MONTHS_ES[date.getUTCMonth()]}`;
}

export function computeDailyCloses(
  series: Record<string, DailyClose[]>,
  asOfIso: string,
  symbols: readonly string[] = DAILY_INDEX_SYMBOLS
): DailyIndexClose[] {
  return symbols.map((symbol) => {
    const bars = (series[symbol] || [])
      .filter(bar => bar.date <= asOfIso && Number.isFinite(bar.close) && bar.close > 0)
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    const last = bars[bars.length - 1] || null;
    const prev = bars[bars.length - 2] || null;
    const dayReturnPct = last && prev
      ? round(((last.close / prev.close) - 1) * 100)
      : null;
    return {
      symbol,
      close: last ? round(last.close, 2) : null,
      prevClose: prev ? round(prev.close, 2) : null,
      dayReturnPct,
      asOf: last ? last.date : null,
    };
  });
}

export function aggregateDailyNewsSentiment(
  news: Array<{ sentiment?: string | null }>
): DailyNewsSentiment | null {
  const tagged = news.filter(n => typeof n.sentiment === 'string' && n.sentiment.length > 0);
  if (tagged.length === 0) return null;
  let positive = 0;
  let negative = 0;
  let neutral = 0;
  for (const n of tagged) {
    if (n.sentiment === 'positive') positive++;
    else if (n.sentiment === 'negative') negative++;
    else neutral++;
  }
  return {
    positive,
    negative,
    neutral,
    total: tagged.length,
    net: round((positive - negative) / tagged.length, 2),
  };
}

function buildInsights(
  indices: DailyIndexClose[],
  pulse: DailyPulse | null,
  newsSentiment: DailyNewsSentiment | null,
  events: DailyEvent[],
  score: number,
  bias: DailyOutlook['bias']
): DailyInsight[] {
  const out: DailyInsight[] = [];
  const ret = (symbol: string) => indices.find(i => i.symbol === symbol)?.dayReturnPct ?? null;
  const spy = ret('SPY');
  const qqq = ret('QQQ');
  const iwm = ret('IWM');
  const rsp = ret('RSP');
  const returns = indices
    .map(i => i.dayReturnPct)
    .filter((n): n is number => n != null && Number.isFinite(n));
  const avgReturn = returns.length > 0
    ? returns.reduce((sum, n) => sum + n, 0) / returns.length
    : null;

  if (spy != null && rsp != null) {
    const gap = spy - rsp;
    if (gap >= 0.4) {
      out.push({
        tag: 'Amplitud',
        text: spy > 0
          ? `El avance lo lideran las megacaps: SPY ${fmtPct(spy)} vs RSP ${fmtPct(rsp)}. El resto del mercado no acompaña; el rally depende de pocos nombres y es más frágil.`
          : `Las megacaps caen menos: SPY ${fmtPct(spy)} vs RSP ${fmtPct(rsp)}. El mercado amplio pesa más y la debilidad está repartida, no solo en los grandes nombres.`,
      });
    } else if (gap <= -0.4) {
      out.push({
        tag: 'Amplitud',
        text: `La amplitud mejora: RSP ${fmtPct(rsp)} ${rsp > 0 ? 'supera a' : 'resiste mejor que'} SPY ${fmtPct(spy)}. Participa más del mercado, una señal más sana que un rally liderado solo por megacaps.`,
      });
    }
  }

  if (spy != null && iwm != null) {
    const gap = iwm - spy;
    if (gap >= 0.5) {
      out.push({
        tag: 'Riesgo',
        text: `Small caps lideran: IWM ${fmtPct(iwm)} vs SPY ${fmtPct(spy)}. El apetito por riesgo sube y el movimiento se amplía más allá de las grandes tecnológicas.`,
      });
    } else if (gap <= -0.5) {
      out.push({
        tag: 'Riesgo',
        text: `El apetito por riesgo no acompaña: IWM ${fmtPct(iwm)} vs SPY ${fmtPct(spy)}. Las small caps se quedan atrás, típico de un mercado que prefiere calidad y no asume riesgo.`,
      });
    }
  }

  if (spy != null && qqq != null) {
    const gap = qqq - spy;
    if (gap >= 0.5) {
      out.push({
        tag: 'Liderazgo',
        text: `Tecnología lidera: QQQ ${fmtPct(qqq)} vs SPY ${fmtPct(spy)}. El impulso se concentra en growth; si el resto no sigue, el mercado queda expuesto a un giro de esos nombres.`,
      });
    } else if (gap <= -0.5) {
      out.push({
        tag: 'Liderazgo',
        text: `El liderazgo no es tecnológico: SPY ${fmtPct(spy)} vs QQQ ${fmtPct(qqq)}. La caída se concentra en growth y el resto aguanta mejor: rotación defensiva, no venta indiscriminada.`,
      });
    }
  }

  if (pulse?.score != null && avgReturn != null) {
    const pulseScore = Math.round(pulse.score);
    if (avgReturn > 0.3 && pulseScore < 40) {
      out.push({
        tag: 'Pulso',
        text: `El precio sube pero el Market Pulse sigue en ${pulseScore}/100. El avance tiene poca confirmación de fondo: miedo, volatilidad o crédito no acompañan.`,
      });
    } else if (avgReturn < -0.3 && pulseScore > 60) {
      out.push({
        tag: 'Pulso',
        text: `El mercado cae pero el Market Pulse está en ${pulseScore}/100. La caída no cambia el tono de fondo; el contexto sigue constructivo y el movimiento parece ruido.`,
      });
    } else if (pulseScore >= 60 && avgReturn > 0) {
      out.push({
        tag: 'Contexto',
        text: `Market Pulse ${pulseScore}/100 y cierre al alza. Precio y contexto apuntan en la misma dirección, lo que da más credibilidad al movimiento.`,
      });
    } else if (pulseScore <= 40 && avgReturn < 0) {
      out.push({
        tag: 'Contexto',
        text: `Market Pulse ${pulseScore}/100 y cierre a la baja. Precio y contexto están alineados: la debilidad no es solo de una sesión.`,
      });
    }
  }

  if (newsSentiment && newsSentiment.total >= 5 && avgReturn != null) {
    const net = Math.round(newsSentiment.net * 100);
    if (newsSentiment.net >= 0.2 && avgReturn < -0.2) {
      out.push({
        tag: 'Noticias',
        text: `Noticias positivas (net ${net > 0 ? '+' : ''}${net}%) pero cierre en rojo. El mercado no compró el relato: el precio manda y la narrativa queda en segundo plano.`,
      });
    } else if (newsSentiment.net <= -0.2 && avgReturn > 0.2) {
      out.push({
        tag: 'Noticias',
        text: `Noticias negativas (net ${net}%) y cierre al alza. El mercado ya lo descontaba y prioriza otros catalizadores; señal de resiliencia.`,
      });
    }
  }

  if (out.length === 0) {
    const label = bias === 'bullish' ? 'alcista' : bias === 'bearish' ? 'bajista' : 'mixto';
    out.push({
      tag: 'Lectura',
      text: `Cierre ${label} con score ${score}/100${events.length > 0 ? ` y ${events.length} catalizadores en agenda` : ''}. Sin divergencias claras entre índices, pulso y noticias: la sesión no deja una señal fuerte.`,
    });
  }

  return out.slice(0, 4);
}

const NARRATIVE_MAX = 166;

function fillTemplate(text: string, values: Record<string, string>): string {
  return text.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? '');
}

function variantPick<T>(options: readonly T[], seed: number, salt: number): T {
  let x = Math.floor(seed / 1000) + salt * 0x9e3779b1;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  x = (x ^ (x >>> 16)) >>> 0;
  return options[x % options.length];
}

const LEADERSHIP_DOWN_LEADS = [
  'S&P {spy} vs Nasdaq {qqq}: growth led the decline; the rest held up.',
  'Nasdaq {qqq} fell more than the S&P {spy}: tech led the selling.',
  'S&P {spy} vs Nasdaq {qqq}: the weakness concentrated in growth.',
  'Tech led the move: Nasdaq {qqq} vs S&P {spy}.',
  'Growth bore the brunt: Nasdaq {qqq} against S&P {spy}.',
];
const LEADERSHIP_DOWN_INTERPS = [
  'Defensive rotation, not indiscriminate selling.',
  'It looks like rotation, not a broad selloff.',
  'Money is rotating, not fleeing risk entirely.',
];
const LEADERSHIP_UP_LEADS = [
  'S&P {spy} vs Nasdaq {qqq}: the move concentrated in growth.',
  'Nasdaq {qqq} outperformed the S&P {spy}: tech led the advance.',
  'S&P {spy} vs Nasdaq {qqq}: growth carried the market.',
  'Tech led the move: Nasdaq {qqq} vs S&P {spy}.',
  'Growth outperformed: Nasdaq {qqq} against S&P {spy}.',
];
const LEADERSHIP_UP_INTERPS = [
  'Not a broad buy signal: it depends on few names.',
  'The rally is narrow and depends on tech.',
  'Broad participation is still missing.',
];
const RISK_OFF_LEADS = [
  'S&P {spy} vs IWM {iwm}: small caps lagged and quality won.',
  'IWM {iwm} trailed the S&P {spy}: small caps stayed weak.',
  'S&P {spy} vs IWM {iwm}: investors avoided small caps.',
  'Small caps were the weak spot: IWM {iwm} vs S&P {spy}.',
  'Risk stayed off: IWM {iwm} vs S&P {spy}.',
];
const RISK_OFF_INTERPS = [
  'Risk aversion, not panic.',
  'This is caution, not capitulation.',
  'Defensive positioning, not broad selling.',
];
const RISK_ON_LEADS = [
  'S&P {spy} vs IWM {iwm}: small caps led and risk appetite rose.',
  'IWM {iwm} beat the S&P {spy}: small caps took the lead.',
  'S&P {spy} vs IWM {iwm}: risk appetite improved.',
  'Small caps took the lead: IWM {iwm} vs S&P {spy}.',
  'Risk appetite improved: IWM {iwm} vs S&P {spy}.',
];
const RISK_ON_INTERPS = [
  'The move is broadening beyond big tech.',
  'Participation is improving beyond megacaps.',
  'The rally is widening, not narrowing.',
];
const BREADTH_WEAK_LEADS = [
  'S&P {spy} vs RSP {rsp}: megacaps led and the rest did not follow.',
  'RSP {rsp} lagged the S&P {spy}: the advance was narrow.',
  'S&P {spy} vs RSP {rsp}: few names did the heavy lifting.',
  'The advance was narrow: S&P {spy} vs equal-weight RSP {rsp}.',
  'Few names led: S&P {spy} vs RSP {rsp}.',
];
const BREADTH_WEAK_INTERPS = [
  'A narrow rally is more fragile than it looks.',
  'Without broader participation, the move is fragile.',
  'The rally lacks breadth.',
];
const BREADTH_IMPROVES_LEADS = [
  'S&P {spy} vs RSP {rsp}: breadth improved and more names joined.',
  'RSP {rsp} beat the S&P {spy}: participation widened.',
  'S&P {spy} vs RSP {rsp}: more stocks joined the move.',
  'Breadth improved: RSP {rsp} vs S&P {spy}.',
  'More names joined: RSP {rsp} vs S&P {spy}.',
];
const BREADTH_IMPROVES_INTERPS = [
  'A healthier signal than a megacap-led rally.',
  'Broader participation makes the move more credible.',
  'This is a healthier tape than a narrow rally.',
];
const PULSE_UP_DIVERGENCE = [
  'Market Pulse {score}/100: the advance lacks confirmation.',
  'Market Pulse {score}/100: the rally is not confirmed by sentiment.',
  'Market Pulse {score}/100: momentum and sentiment disagree.',
];
const PULSE_DOWN_DIVERGENCE = [
  'Market Pulse {score}/100: the drop does not change the backdrop.',
  'Market Pulse {score}/100: sentiment remains constructive despite the drop.',
  'Market Pulse {score}/100: the selloff lacks confirmation.',
];
const PULSE_ALIGNED_UP = [
  'Market Pulse {score}/100: context and price aligned.',
  'Market Pulse {score}/100: sentiment confirms the advance.',
  'Market Pulse {score}/100: price and mood agree.',
];
const PULSE_ALIGNED_DOWN = [
  'Market Pulse {score}/100: not just one session.',
  'Market Pulse {score}/100: the weakness looks broader than a day.',
  'Market Pulse {score}/100: sentiment stays cautious.',
];
const PULSE_NEUTRAL = [
  'Market Pulse {score}/100: neutral backdrop.',
  'Market Pulse {score}/100: no clear bias.',
  'Market Pulse {score}/100: mixed sentiment.',
];
const NEWS_POSITIVE_RED = [
  'Positive news (net {net}%) was not enough: price ruled.',
  'Even with positive headlines (net {net}%), sellers stayed in control.',
  'Good news (net {net}%) did not lift prices.',
];
const NEWS_NEGATIVE_GREEN = [
  'Negative news (net {net}%) did not weigh: already priced.',
  'Bad headlines (net {net}%) were ignored: the market had priced them.',
  'The market shrugged off negative news (net {net}%).',
];

export function buildNarrative(
  indices: DailyIndexClose[],
  pulse: DailyPulse | null,
  newsSentiment: DailyNewsSentiment | null,
  score: number,
  bias: DailyOutlook['bias'],
  seed: number
): string {
  const ret = (symbol: string) => indices.find(i => i.symbol === symbol)?.dayReturnPct ?? null;
  const spy = ret('SPY');
  const qqq = ret('QQQ');
  const iwm = ret('IWM');
  const rsp = ret('RSP');
  const returns = indices
    .map(i => i.dayReturnPct)
    .filter((n): n is number => n != null && Number.isFinite(n));
  const avgReturn = returns.length > 0
    ? returns.reduce((sum, n) => sum + n, 0) / returns.length
    : null;
  const pulseScore = pulse?.score != null ? Math.round(pulse.score) : null;
  const label = bias === 'bullish' ? 'higher' : bias === 'bearish' ? 'lower' : 'mixed';
  const sentences: string[] = [];
  const values = {
    spy: spy != null ? fmtPct(spy) : '—',
    qqq: qqq != null ? fmtPct(qqq) : '—',
    iwm: iwm != null ? fmtPct(iwm) : '—',
    rsp: rsp != null ? fmtPct(rsp) : '—',
  };

  const add = (sentence: string | null) => {
    if (!sentence) return;
    const candidate = [...sentences, sentence].join(' ');
    if (candidate.length <= NARRATIVE_MAX) sentences.push(sentence);
  };

  const signals: Array<{ weight: number; lead: string; interpretation: string }> = [];
  if (spy != null && qqq != null && Math.abs(qqq - spy) >= 0.5) {
    signals.push({
      weight: Math.abs(qqq - spy) / 0.5,
      lead: fillTemplate(variantPick(qqq > spy ? LEADERSHIP_UP_LEADS : LEADERSHIP_DOWN_LEADS, seed, 11), values),
      interpretation: variantPick(qqq > spy ? LEADERSHIP_UP_INTERPS : LEADERSHIP_DOWN_INTERPS, seed, 12),
    });
  }
  if (spy != null && iwm != null && Math.abs(iwm - spy) >= 0.5) {
    signals.push({
      weight: Math.abs(iwm - spy) / 0.5,
      lead: fillTemplate(variantPick(iwm > spy ? RISK_ON_LEADS : RISK_OFF_LEADS, seed, 13), values),
      interpretation: variantPick(iwm > spy ? RISK_ON_INTERPS : RISK_OFF_INTERPS, seed, 14),
    });
  }
  if (spy != null && rsp != null && Math.abs(spy - rsp) >= 0.4) {
    signals.push({
      weight: Math.abs(spy - rsp) / 0.4,
      lead: fillTemplate(variantPick(spy > rsp ? BREADTH_WEAK_LEADS : BREADTH_IMPROVES_LEADS, seed, 15), values),
      interpretation: variantPick(spy > rsp ? BREADTH_WEAK_INTERPS : BREADTH_IMPROVES_INTERPS, seed, 16),
    });
  }
  const primary = signals.sort((a, b) => b.weight - a.weight)[0] || null;

  let pulseSentence: string | null = null;
  if (pulseScore != null) {
    const pulseValues = { score: String(pulseScore) };
    let options: readonly string[];
    if (avgReturn != null && avgReturn > 0.3 && pulseScore < 40) options = PULSE_UP_DIVERGENCE;
    else if (avgReturn != null && avgReturn < -0.3 && pulseScore > 60) options = PULSE_DOWN_DIVERGENCE;
    else if (pulseScore >= 60 && avgReturn != null && avgReturn > 0) options = PULSE_ALIGNED_UP;
    else if (pulseScore <= 40 && avgReturn != null && avgReturn < 0) options = PULSE_ALIGNED_DOWN;
    else options = PULSE_NEUTRAL;
    pulseSentence = fillTemplate(variantPick(options, seed, 31), pulseValues);
  }

  let newsSentence: string | null = null;
  if (newsSentiment && newsSentiment.total >= 5 && avgReturn != null) {
    const net = Math.round(newsSentiment.net * 100);
    let options: readonly string[] | null = null;
    if (newsSentiment.net >= 0.2 && avgReturn < -0.2) options = NEWS_POSITIVE_RED;
    else if (newsSentiment.net <= -0.2 && avgReturn > 0.2) options = NEWS_NEGATIVE_GREEN;
    if (options) {
      newsSentence = fillTemplate(variantPick(options, seed, 41), { net: `${net > 0 ? '+' : ''}${net}` });
    }
  }

  add(primary?.lead ?? null);
  add(primary?.interpretation ?? null);
  add(pulseSentence);
  add(newsSentence);

  if (sentences.length === 0) {
    return `The market closed ${label} with a score of ${score}/100. No clear divergence across indices, pulse and news.`;
  }
  return sentences.join(' ').replace(/\s+/g, ' ').trim();
}

function deterministicOutlook(
  indices: DailyIndexClose[],
  pulse: DailyPulse | null,
  newsSentiment: DailyNewsSentiment | null,
  events: DailyEvent[],
  etDate: string,
  seed: number
): DailyOutlook {
  const returns = indices
    .map(i => i.dayReturnPct)
    .filter((n): n is number => n != null && Number.isFinite(n));
  const avgReturn = returns.length > 0
    ? returns.reduce((sum, n) => sum + clamp(n, -6, 6), 0) / returns.length
    : 0;
  const pulseContribution = pulse?.score != null ? (pulse.score - 50) * 0.4 : 0;
  const newsContribution = newsSentiment ? newsSentiment.net * 25 : 0;
  const score = round(clamp(50 + avgReturn * 10 + pulseContribution + newsContribution, 0, 100));

  const bias: DailyOutlook['bias'] = score > 55 ? 'bullish' : score < 45 ? 'bearish' : 'neutral';
  const label = bias === 'bullish' ? 'alcista' : bias === 'bearish' ? 'bajista' : 'mixto';
  const spy = indices.find(i => i.symbol === 'SPY');
  const qqq = indices.find(i => i.symbol === 'QQQ');
  const returnsText = [
    spy?.dayReturnPct != null ? `SPY ${fmtPct(spy.dayReturnPct)}` : null,
    qqq?.dayReturnPct != null ? `QQQ ${fmtPct(qqq.dayReturnPct)}` : null,
  ].filter(Boolean).join(' · ') || 'índices sin cierre disponible';
  const pulseText = pulse?.score != null ? `Pulse ${Math.round(pulse.score)}/100` : 'Pulse sin dato';
  const headline = `Cierre ${label} del ${shortDate(etDate)}: ${returnsText} · ${pulseText}`;

  const mainEvents = events.slice(0, 3).map(e => e.title);
  const eventText = mainEvents.length > 0 ? ` Quedan en agenda: ${mainEvents.join(', ')}.` : ' Sin catalizadores relevantes en agenda.';
  const scenarios: DailyOutlook['scenarios'] = [
    {
      label: 'Base',
      text: `Lectura de cierre ${label} con score ${score}/100.${eventText}`,
    },
    {
      label: 'Alcista',
      text: bias === 'bullish'
        ? 'La fuerza de la sesión puede extenderse si los próximos catalizadores confirman la dirección.'
        : 'Una sorpresa positiva en los próximos catalizadores podría revertir la debilidad del cierre.',
    },
    {
      label: 'Bajista',
      text: bias === 'bearish'
        ? 'La presión vendedora puede continuar si no aparece un catalizador que revierta el tono.'
        : 'Un dato adverso podría pesar después de una sesión sin dirección clara.',
    },
  ];

  const risks: string[] = events.slice(0, 4).map(e => `${e.emoji || '•'} ${e.title}${e.importance >= 88 ? ' · alta relevancia' : ''}`);
  if (risks.length === 0) risks.push('Sin catalizadores de alta relevancia en la sesión.');
  if (pulse == null) risks.push('Market Pulse no disponible: se omiten las probabilidades históricas.');

  const watchlist = Array.from(new Set(
    events
      .filter(e => e.symbol)
      .map(e => String(e.symbol).toUpperCase())
  )).slice(0, 5);

  const strongIndices = returns.length >= 2;
  const confidence: DailyOutlook['confidence'] = strongIndices && pulse?.score != null && newsSentiment
    ? 'high'
    : strongIndices || pulse?.score != null
      ? 'medium'
      : 'low';

  const insights = buildInsights(indices, pulse, newsSentiment, events, score, bias);
  const narrative = buildNarrative(indices, pulse, newsSentiment, score, bias, seed);
  return { headline, bias, confidence, score, scenarios, risks, watchlist, insights, narrative };
}

export function buildDailySummary(input: DailySummaryInput): DailySummaryResult {
  const asOf = input.asOf instanceof Date ? input.asOf : new Date(input.asOf);
  const et = etDateParts(asOf);
  const weekday = ET_WEEKDAYS[et.weekday] || et.weekday;
  const indices = input.indices || (input.series ? computeDailyCloses(input.series, et.date) : []);
  const events = (input.events || [])
    .filter(event => event.iso === et.date)
    .sort((a, b) => b.importance - a.importance || (a.title < b.title ? -1 : a.title > b.title ? 1 : 0))
    .slice(0, 10);
  const pulse = input.pulse || null;
  const newsSentiment = input.newsSentiment || null;
  const notes: string[] = [];
  const warnings: string[] = [];

  const available = indices.some(i => i.dayReturnPct != null) || !!pulse?.score || !!newsSentiment?.total || events.length > 0;
  if (!available) warnings.push('No hay datos suficientes para construir el resumen diario.');
  if (!pulse) notes.push('Market Pulse no disponible: se omiten las probabilidades históricas.');
  if (!newsSentiment) notes.push('Noticias sin clasificación de sentimiento: se omiten en el cómputo.');
  if (indices.length > 0 && indices.every(i => i.asOf !== et.date)) {
    notes.push(`El último cierre disponible es ${indices.find(i => i.asOf)?.asOf || 'anterior'}; el dato del día puede estar pendiente.`);
  }

  return {
    etDate: et.date,
    weekday,
    available,
    indices,
    pulse,
    events,
    newsSentiment,
    outlook: deterministicOutlook(indices, pulse, newsSentiment, events, et.date, asOf.getTime()),
    notes,
    warnings,
  };
}
