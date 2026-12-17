/**
 * Perfiles de trader.
 *
 * El usuario elige su perfil (day trade, swing, posición, largo plazo) y la
 * plataforma se organiza alrededor de él: cada sección del menú muestra el
 * submenú de páginas que corresponden a su horizonte, y cada página abre con
 * los parámetros por defecto de ese horizonte (DTE de las expiraciones, scope
 * del screener de gamma, etc.).
 *
 * Todo es puro y testeable: la UI solo lo consume.
 */

export type TraderProfile = 'day' | 'swing' | 'position' | 'longterm';

/** Secciones del menú. El orden de estas secciones es el orden del sidebar. */
export type NavSection = 'core' | 'trading' | 'analysis' | 'tools';

export interface ProfileNavItem {
  view: string;
  label: string;
  badge?: string;
  minPlan?: 'pro' | 'elite' | 'enterprise';
}

export interface ProfileNavSection {
  section: NavSection;
  items: ProfileNavItem[];
}

export interface ProfileDefaults {
  /** Ventana de DTE preferida para los contratos de opciones. */
  dteMin: number;
  dteMax: number;
  /** DTE "óptimo" (centro de la ventana) para los picks. */
  dteSweet: number;
  /** Scope por defecto del Gamma Screener. */
  gammaScope: 'nearest' | 'weekly' | 'monthly' | 'all';
  /** Horizonte operativo (etiqueta de la recomendación). */
  horizon: 'day' | 'swing' | 'position';
  /** Días que se mira hacia atrás en los datos de momentum (5/10/20/60). */
  momentumLookback: number;
}

export interface TraderProfileDef {
  id: TraderProfile;
  label: string;
  shortLabel: string;
  icon: string;
  tagline: string;
  description: string;
  /** Qué espera hacer este usuario en la plataforma. */
  bullets: string[];
  defaults: ProfileDefaults;
  nav: ProfileNavSection[];
}

/**
 * Páginas por perfil, agrupadas por sección del menú.
 * Inicio (analyzer) y las páginas universales (watchlist, portfolio,
 * catalizadores) están en todos los perfiles: son transversales.
 */
export const PROFILE_NAV: Record<TraderProfile, ProfileNavSection[]> = {
  day: [
    {
      section: 'core',
      items: [
        { view: 'briefing', label: 'Briefing' },
        { view: 'market-pulse', label: 'Market Pulse' },
        { view: 'market-insights', label: 'Market Insights', minPlan: 'enterprise' },
        { view: 'screener', label: 'Screener' },
        { view: 'catalysts', label: 'Catalysts' },
      ],
    },
    {
      section: 'trading',
      items: [
        { view: 'trade-picks', label: 'Trade Picks' },
        { view: 'trade-journal', label: 'Trade Journal' },
        { view: 'near-emas', label: 'Near EMAs', minPlan: 'pro' },
        { view: 'spy-timing', label: 'SPY 0/3 Timing', minPlan: 'pro' },
        { view: 'algo-alerts', label: 'Algo Alerts' },
        { view: 'options', label: 'Options' },
        { view: 'options-sim', label: 'Options Sim' },
      ],
    },
    {
      section: 'analysis',
      items: [
        { view: 'ai-coach', label: 'AI Coach' },
        { view: 'eps-valuation', label: 'Price vs EPS' },
      ],
    },
    {
      section: 'tools',
      items: [
        { view: 'trading-trainer', label: 'Trainer' },
        { view: 'watchlist', label: 'Watchlist' },
        { view: 'portfolio', label: 'Portfolio' },
        { view: 'portfolio-xray', label: 'Portfolio X-Ray', minPlan: 'pro' },
      ],
    },
  ],

  swing: [
    {
      section: 'core',
      items: [
        { view: 'briefing', label: 'Briefing' },
        { view: 'market-pulse', label: 'Market Pulse' },
        { view: 'market-insights', label: 'Market Insights', minPlan: 'enterprise' },
        { view: 'dashboard', label: 'Dashboard' },
        { view: 'screener', label: 'Screener' },
        { view: 'catalysts', label: 'Catalysts' },
      ],
    },
    {
      section: 'trading',
      items: [
        { view: 'trade-picks', label: 'Trade Picks' },
        { view: 'trade-journal', label: 'Trade Journal' },
        { view: 'near-emas', label: 'Near EMAs', minPlan: 'pro' },
        { view: 'spy-timing', label: 'SPY 0/3 Timing', minPlan: 'pro' },
        { view: 'gamma-screener', label: 'Gamma Screener' },
        { view: 'options', label: 'Options' },
        { view: 'options-sim', label: 'Options Sim' },
        { view: 'backtest', label: 'Backtest' },
      ],
    },
    {
      section: 'analysis',
      items: [
        { view: 'ai-coach', label: 'AI Coach' },
        { view: 'eps-valuation', label: 'Price vs EPS' },
      ],
    },
    {
      section: 'tools',
      items: [
        { view: 'watchlist', label: 'Watchlist' },
        { view: 'portfolio', label: 'Portfolio' },
        { view: 'portfolio-xray', label: 'Portfolio X-Ray', minPlan: 'pro' },
      ],
    },
  ],

  position: [
    {
      section: 'core',
      items: [
        { view: 'briefing', label: 'Briefing' },
        { view: 'market-pulse', label: 'Market Pulse' },
        { view: 'market-insights', label: 'Market Insights', minPlan: 'enterprise' },
        { view: 'dashboard', label: 'Dashboard' },
        { view: 'screener', label: 'Screener' },
        { view: 'catalysts', label: 'Catalysts' },
      ],
    },
    {
      section: 'trading',
      items: [
        { view: 'trade-journal', label: 'Trade Journal' },
        { view: 'near-emas', label: 'Near EMAs', minPlan: 'pro' },
        { view: 'gamma-screener', label: 'Gamma Screener' },
        { view: 'options', label: 'Options' },
        { view: 'backtest', label: 'Backtest' },
      ],
    },
    {
      section: 'analysis',
      items: [
        { view: 'ai-coach', label: 'AI Coach' },
        { view: 'eps-valuation', label: 'Price vs EPS' },
        { view: 'inversor-inteligente', label: 'Value Investing' },
        { view: 'classification', label: 'Classification' },
      ],
    },
    {
      section: 'tools',
      items: [
        { view: 'watchlist', label: 'Watchlist' },
        { view: 'portfolio', label: 'Portfolio' },
        { view: 'portfolio-xray', label: 'Portfolio X-Ray', minPlan: 'pro' },
      ],
    },
  ],

  longterm: [
    {
      section: 'core',
      items: [
        { view: 'market-pulse', label: 'Market Pulse' },
        { view: 'market-insights', label: 'Market Insights', minPlan: 'enterprise' },
        { view: 'dashboard', label: 'Dashboard' },
        { view: 'catalysts', label: 'Catalysts' },
      ],
    },
    {
      section: 'trading',
      items: [
        { view: 'trade-journal', label: 'Trade Journal' },
        { view: 'near-emas', label: 'Near EMAs', minPlan: 'pro' },
        { view: 'options', label: 'Options' },
        { view: 'backtest', label: 'Backtest' },
      ],
    },
    {
      section: 'analysis',
      items: [
        { view: 'ai-coach', label: 'AI Coach' },
        { view: 'eps-valuation', label: 'Price vs EPS' },
        { view: 'inversor-inteligente', label: 'Value Investing' },
        { view: 'classification', label: 'Classification' },
      ],
    },
    {
      section: 'tools',
      items: [
        { view: 'watchlist', label: 'Watchlist' },
        { view: 'portfolio', label: 'Portfolio' },
        { view: 'portfolio-xray', label: 'Portfolio X-Ray', minPlan: 'pro' },
      ],
    },
  ],
};

/** Definición completa de cada perfil. */
export const PROFILES: Record<TraderProfile, TraderProfileDef> = {
  day: {
    id: 'day',
    label: 'Day Trader',
    shortLabel: 'Day',
    icon: '🕐',
    tagline: 'Intraday: fast decisions, sharp setups',
    description:
      'Session signals, live alerts, and short-dated option structures. Everything you need to trade within the day.',
    bullets: [
      'Expirations from 0 to 7 days',
      'Session alerts and catalysts',
      'Simulator to plan the trade before entry',
    ],
    defaults: {
      dteMin: 0,
      dteMax: 7,
      dteSweet: 3,
      gammaScope: 'nearest',
      horizon: 'day',
      momentumLookback: 5,
    },
    nav: PROFILE_NAV.day,
  },
  swing: {
    id: 'swing',
    label: 'Swing Trader',
    shortLabel: 'Swing',
    icon: '📈',
    tagline: 'Days to weeks: setups, gamma, and risk',
    description:
      'Momentum setups with days of advance notice, gamma maps for targets, and a daily pick with a liquid contract.',
    bullets: [
      'Expirations from 14 to 45 days',
      'Gamma Screener: a levels map that works over days',
      'Trade Picks with stop and target in premium',
    ],
    defaults: {
      dteMin: 14,
      dteMax: 40,
      dteSweet: 38,
      gammaScope: 'weekly',
      horizon: 'swing',
      momentumLookback: 10,
    },
    nav: PROFILE_NAV.swing,
  },
  position: {
    id: 'position',
    label: 'Position',
    shortLabel: 'Position',
    icon: '📊',
    tagline: 'Weeks to months: conviction with a plan',
    description:
      'Fundamental and technical analysis to build positions: valuation, long-term catalysts, and backtests.',
    bullets: [
      'Expirations from 45 to 120 days',
      'Value Investing and Classification as decision base',
      'Macro catalysts and dividends as drivers',
    ],
    defaults: {
      dteMin: 45,
      dteMax: 120,
      dteSweet: 60,
      gammaScope: 'monthly',
      horizon: 'position',
      momentumLookback: 20,
    },
    nav: PROFILE_NAV.position,
  },
  longterm: {
    id: 'longterm',
    label: 'Long Term',
    shortLabel: 'Long Term',
    icon: '🏦',
    tagline: 'Months to years: the business, not the chart',
    description:
      'Long-term investing: fundamentals, dividends, macro catalysts, and portfolio tracking.',
    bullets: [
      'Expirations from 60 to 180 days',
      'Focus on fundamentals and dividends',
      'Portfolio and performance tracking',
    ],
    defaults: {
      dteMin: 60,
      dteMax: 180,
      dteSweet: 90,
      gammaScope: 'all',
      horizon: 'position',
      momentumLookback: 60,
    },
    nav: PROFILE_NAV.longterm,
  },
};

export const PROFILE_IDS: TraderProfile[] = ['day', 'swing', 'position', 'longterm'];

/** Jerarquía de planes (misma que usa el sidebar para los badges). */
export const PLAN_RANK: Record<string, number> = { free: 0, pro: 1, elite: 2, enterprise: 3 };

/** Etiquetas de las secciones del menú, en orden. */
export const SECTION_LABELS: Record<NavSection, string> = {
  core: '',
  trading: 'Trading',
  analysis: 'Analysis',
  tools: 'More',
};

export const SECTION_ORDER: NavSection[] = ['core', 'trading', 'analysis', 'tools'];

export function isTraderProfile(v: unknown): v is TraderProfile {
  return typeof v === 'string' && (PROFILE_IDS as string[]).includes(v);
}

export function getProfile(id: string | null | undefined): TraderProfileDef | null {
  return isTraderProfile(id) ? PROFILES[id] : null;
}

/** Items de navegación de un perfil, aplanados (para searches y tests). */
export function profileViews(id: TraderProfile): string[] {
  // 'analyzer' (Inicio) está siempre en el menú, en todos los perfiles.
  return ['analyzer', ...PROFILE_NAV[id].flatMap((s) => s.items.map((i) => i.view))];
}

/** ¿La vista pertenece a este perfil? */
export function viewInProfile(id: TraderProfile, view: string): boolean {
  return profileViews(id).includes(view);
}

/** ¿Alguna sección de este perfil contiene esta vista? (sin contar Inicio) */
export function profileHasView(id: TraderProfile, view: string): boolean {
  return PROFILE_NAV[id].some((s) => s.items.some((i) => i.view === view));
}

/** Página de inicio por perfil (la que se abre al entrar). */
export function defaultViewForProfile(id: TraderProfile, plan = 'free'): string {
  const preferred =
    id === 'day' || id === 'swing' ? 'trade-picks' : 'inversor-inteligente';
  const rank = PLAN_RANK[plan] ?? 0;
  const item = PROFILE_NAV[id]
    .flatMap((s) => s.items)
    .find((i) => i.view === preferred);
  // Si la vista preferida está bloqueada para el plan del usuario, se abre
  // Inicio (el análisis de símbolo, disponible siempre).
  if (!item || !item.minPlan) return preferred;
  return rank >= (PLAN_RANK[item.minPlan] ?? 0) ? preferred : 'analyzer';
}

/** Etiqueta legible del horizonte para la UI. */
export function horizonLabel(horizon: ProfileDefaults['horizon']): string {
  switch (horizon) {
    case 'day':
      return 'Day Trade';
    case 'swing':
      return 'Swing';
    case 'position':
      return 'Position';
  }
}
