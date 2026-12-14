'use client';

import { track } from '@vercel/analytics';
import { type FunnelEvent } from './funnel';

type FunnelProperties = Record<string, string | number | boolean | null | undefined>;

const VISITOR_KEY = 'prospector:visitor-id';
const FIRST_VISIT_KEY = 'prospector:first-visit-at';
const RETURN_7D_KEY = 'prospector:return-7d-tracked';
const FIRST_ANALYSIS_KEY = 'prospector:first-analysis-tracked';
const BRIEFING_SESSION_KEY = 'prospector:briefing-view-session';

let visitSentThisLoad = false;

function safeGet(storage: Storage | undefined, key: string): string | null {
  try {
    return storage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function safeSet(storage: Storage | undefined, key: string, value: string): void {
  try {
    storage?.setItem(key, value);
  } catch {
    /* ignore */
  }
}

function createVisitorId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    /* ignore */
  }
  return `v-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function getVisitorId(): string | null {
  if (typeof window === 'undefined') return null;
  const existing = safeGet(window.localStorage, VISITOR_KEY);
  if (existing) return existing;
  const created = createVisitorId();
  safeSet(window.localStorage, VISITOR_KEY, created);
  return created;
}

function cleanProperties(properties: FunnelProperties): Record<string, string | number | boolean | null> {
  const output: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (value !== undefined) output[key] = value;
  }
  return output;
}

export function trackFunnelEvent(event: FunnelEvent, properties: FunnelProperties = {}): void {
  if (typeof window === 'undefined') return;
  const visitorId = getVisitorId();
  if (!visitorId) return;

  const clean = cleanProperties(properties);
  try {
    track(event, { ...clean, path: window.location.pathname });
  } catch {
    /* ignore analytics failures */
  }

  try {
    fetch('/api/analytics/event', {
      method: 'POST',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event,
        visitorId,
        path: window.location.pathname,
        properties: clean,
      }),
    }).catch(() => {});
  } catch {
    /* ignore analytics failures */
  }
}

export function trackReturn7d(): void {
  if (typeof window === 'undefined') return;
  const now = Date.now();
  const firstVisit = Number(safeGet(window.localStorage, FIRST_VISIT_KEY) || 0);
  if (!firstVisit) {
    safeSet(window.localStorage, FIRST_VISIT_KEY, String(now));
    return;
  }
  if (now - firstVisit < 7 * 86400000) return;
  if (safeGet(window.localStorage, RETURN_7D_KEY)) return;
  safeSet(window.localStorage, RETURN_7D_KEY, '1');
  trackFunnelEvent('return_7d', { days: Math.floor((now - firstVisit) / 86400000) });
}

export function trackVisit(): void {
  if (typeof window === 'undefined') return;
  trackReturn7d();
  // Una carga de la app = una visita. El HLL de Redis deduplica por
  // `visitorId`, así que los únicos no se inflan aunque se envíe cada vez.
  if (visitSentThisLoad) return;
  visitSentThisLoad = true;
  trackFunnelEvent('visit');
}

export function trackSignupOnce(userId?: string | null): void {
  if (typeof window === 'undefined' || !userId) return;
  const key = `prospector:signup-tracked:${userId}`;
  if (safeGet(window.localStorage, key)) return;
  safeSet(window.localStorage, key, '1');
  trackFunnelEvent('signup');
}

/** Se dispara al abrir el modal de registro/login o pulsar "Continuar con Google". */
export function trackSignupStart(method: 'google' | 'email' = 'google'): void {
  if (typeof window === 'undefined') return;
  trackFunnelEvent('signup_start', { method });
}

/** Se dispara cuando el proveedor o el callback devuelven un error de autenticación. */
export function trackSignupError(reason: string, method: 'google' | 'email' = 'google'): void {
  if (typeof window === 'undefined') return;
  trackFunnelEvent('signup_error', { reason: reason.slice(0, 80), method });
}

export function trackFirstAnalysis(properties: FunnelProperties = {}): void {
  if (typeof window === 'undefined') return;
  if (safeGet(window.localStorage, FIRST_ANALYSIS_KEY)) return;
  safeSet(window.localStorage, FIRST_ANALYSIS_KEY, new Date().toISOString());
  trackFunnelEvent('first_analysis', properties);
}

export function trackBriefingView(): void {
  if (typeof window === 'undefined') return;
  if (safeGet(window.sessionStorage, BRIEFING_SESSION_KEY)) return;
  safeSet(window.sessionStorage, BRIEFING_SESSION_KEY, '1');
  trackFunnelEvent('briefing_view');
}
