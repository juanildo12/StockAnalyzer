'use client';

import { useEffect, useRef, useState } from 'react';
import { colors as C, spacing as S, radius as R, font as F } from '@/src/utils/webTheme';
import { priceOptionAt } from '@/src/lib/options/tradeRisk';
import { useSession } from 'next-auth/react';

type Trade = any;

type ContractQuote = {
  price: number | null;
  bid: number | null;
  ask: number | null;
  last: number | null;
  spot: number | null;
  dte: number;
  source: 'mid' | 'last' | 'intrinsic' | 'none';
};

function contractKey(t: any): string {
  const sym = String(t.symbol || '').toUpperCase();
  const type = String(t.contractType || t.direction || '').toUpperCase();
  const strike = Number(t.contractStrike);
  const expiry = t.contractExpiry ? new Date(t.contractExpiry).toISOString().slice(0, 10) : '';
  return `${sym}|${type}|${strike}|${expiry}`;
}

const LOCAL_KEY = 'trade-journal-local';

function isLocalTrade(t: any): boolean {
  return String(t?.id || '').startsWith('local-') || t?.userId === 'local';
}

function isClosedTrade(t: any): boolean {
  return String(t?.status || '').toUpperCase() === 'CLOSED' || t?.exitPrice != null;
}

function entryOf(t: any) {
  return t?.entryPrice != null ? Number(t.entryPrice) : t?.premium != null ? Number(t.premium) : null;
}

/** WIN/LOSS/BE a partir del outcome; si falta, se deduce del P&L (entry vs exit). */
function tradeResult(t: any): 'WIN' | 'LOSS' | 'BE' | null {
  const o = String(t?.outcome || '').toUpperCase();
  if (o === 'WIN' || o === 'LOSS' || o === 'BE') return o;
  const entry = entryOf(t);
  const exit = t?.exitPrice != null ? Number(t.exitPrice) : null;
  if (entry != null && exit != null) {
    const pnl = exit - entry;
    if (pnl > 0) return 'WIN';
    if (pnl < 0) return 'LOSS';
    return 'BE';
  }
  return null;
}

function updateLocalTrade(id: string, patch: any) {
  try {
    const list = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
    const next = list.map((t: any) => (t.id === id ? { ...t, ...patch } : t));
    localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
  } catch {}
}

function removeLocalTrade(id: string) {
  try {
    const list = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
    localStorage.setItem(LOCAL_KEY, JSON.stringify(list.filter((t: any) => t.id !== id)));
  } catch {}
}

function addLocalTrade(trade: any) {
  try {
    const list = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
    list.unshift(trade);
    localStorage.setItem(LOCAL_KEY, JSON.stringify(list.slice(0, 500)));
  } catch {}
}

function fmt(n: any, d = 2) {
  if (n == null || isNaN(Number(n))) return '—';
  return Number(n).toFixed(d);
}
function fmtUsd(n: any) {
  if (n == null || isNaN(Number(n))) return '—';
  const v = Number(n);
  const sign = v >= 0 ? '+' : '';
  return sign + v.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
}
function fmtDate(value: any) {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('es-ES', { dateStyle: 'medium', timeStyle: 'short' });
}
function fmtDateOnly(value: any) {
  if (!value) return '—';
  const s = String(value);
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
}
function fmtPrice(n: any) {
  if (n == null || isNaN(Number(n))) return '—';
  return `$${Number(n).toFixed(2)}`;
}

function premiumLevels(t: any): { target: number; stop: number } | null {
  const snap = t?.pickSnapshot || {};
  const contract = snap.contract || {};
  const entry = Number(snap.entry);
  const target = Number(t?.target);
  const stop = Number(t?.stop);
  const strike = Number(t?.contractStrike ?? contract.strike);
  const premium = Number(t?.premium ?? contract.premium ?? t?.entryPrice);
  const iv = Number(contract.impliedVolatility ?? 0);
  const dte = Number(contract.daysToExpiration ?? 0);
  const delta = contract.delta != null ? Number(contract.delta) : null;
  const isCall = String(t?.contractType || t?.direction || 'CALL').toUpperCase() === 'CALL';
  if (![entry, target, stop, strike, premium].every(Number.isFinite) || entry <= 0 || premium <= 0) return null;
  const input = { entry, target, stop, strike, premium, iv, dte, isCall, delta };
  return {
    target: priceOptionAt(input, target, entry),
    stop: priceOptionAt(input, stop, entry),
  };
}

function levelText(kind: 'tp' | 'sl', price: any, premium?: number | null) {
  const p = price != null && Number.isFinite(Number(price)) ? Number(price).toFixed(2) : '—';
  return `${kind} ${p}${premium != null && Number.isFinite(premium) ? `(${premium.toFixed(2)})` : ''}`;
}

export default function TradeJournalView() {
  const { data: session } = useSession();
  const [tab, setTab] = useState<'trades' | 'stats'>('trades');
  const [trades, setTrades] = useState<Trade[]>([]);
  const [stats, setStats] = useState<any>(null);
  const [quotes, setQuotes] = useState<Record<string, ContractQuote>>({});
  const [spots, setSpots] = useState<Record<string, number | null>>({});
  const [quotesLoading, setQuotesLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'ALL' | 'OPEN' | 'CLOSED' | 'WIN' | 'LOSS'>('OPEN');
  const [modal, setModal] = useState(false);
  const [closeModal, setCloseModal] = useState<Trade | null>(null);
  const [detailTrade, setDetailTrade] = useState<Trade | null>(null);
  const [form, setForm] = useState<any>({ symbol: '', direction: 'CALL', qty: 1, entryPrice: '', target: '', stop: '', notes: '' });
  const [closeForm, setCloseForm] = useState<any>({ exitPrice: '', outcome: 'WIN', notes: '' });
  const [autoCloseNotice, setAutoCloseNotice] = useState<string | null>(null);
  const stopAttempts = useRef<Set<string>>(new Set());

  const loadLocal = () => {
    try {
      const local = JSON.parse(localStorage.getItem(LOCAL_KEY) || '[]');
      return local.map((t: any) => ({ ...t, userId: 'local' }));
    } catch { return []; }
  };

  const fetchQuotes = async (all: Trade[]): Promise<Record<string, ContractQuote>> => {
    const open = all.filter((t) => !isClosedTrade(t));
    const contracts = open
      .filter((t) => t.contractStrike != null && t.contractExpiry != null)
      .map((t) => ({
        symbol: t.symbol,
        type: String(t.contractType || t.direction || 'CALL').toUpperCase(),
        strike: Number(t.contractStrike),
        expiry: t.contractExpiry,
      }));
    const symbols = Array.from(new Set(open.map((t) => String(t.symbol || '').toUpperCase()).filter(Boolean)));
    if (contracts.length === 0 && symbols.length === 0) { setQuotes({}); setSpots({}); return {}; }
    setQuotesLoading(true);
    let result: Record<string, ContractQuote> = {};
    try {
      const res = await fetch('/api/trade-journal/quotes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contracts, symbols }),
      });
      const json = await res.json();
      result = json?.quotes || {};
      setQuotes(result);
      setSpots(json?.spots || {});
    } catch {
      setQuotes({});
    }
    setQuotesLoading(false);
    return result;
  };

  const spotOf = (t: any): number | null => {
    const sym = String(t?.symbol || '').toUpperCase();
    const fromSpots = spots[sym];
    if (fromSpots != null && Number.isFinite(Number(fromSpots))) return Number(fromSpots);
    const q = quotes[contractKey(t)];
    if (q?.spot != null && Number.isFinite(Number(q.spot))) return Number(q.spot);
    for (const v of Object.values(quotes)) {
      if (String((v as any)?.symbol || '').toUpperCase() === sym && (v as any)?.spot != null) return Number((v as any).spot);
    }
    return null;
  };

  /**
   * Cierra automáticamente los trades abiertos cuando el precio toca su stop.
   *
   * Los trades de Trade Picks guardan `stop` en precio de la ACCIÓN (igual que
   * la resolución de picks) → se compara con el spot. Los manuales usan la
   * prima del contrato → se comparan con el mark. Nunca se cierra a ciegas:
   * exige un precio en vivo y que el stop esté del lado correcto de la entrada.
   */
  const autoCloseStops = async (all: Trade[], quotesMap: Record<string, ContractQuote>): Promise<boolean> => {
    const exitDate = new Date().toISOString();
    let closedCount = 0;

    for (const t of all) {
      if (isClosedTrade(t) || t.stop == null) continue;
      if (stopAttempts.current.has(t.id)) continue;

      const stop = Number(t.stop);
      if (!Number.isFinite(stop) || stop <= 0) continue;

      const dir = String(t.direction || t.contractType || 'CALL').toUpperCase();
      const stockStop = t.source === 'trade-picks' || t.pickSnapshot?.entry != null;
      const q = quotesMap[contractKey(t)];
      const spot = q?.spot ?? null;
      const mark = q?.price ?? null;

      let hit = false;
      let trigger = '';
      if (stockStop) {
        const entryStock = Number(t.pickSnapshot?.entry);
        if (Number.isFinite(entryStock)) {
          // Stop mal ubicado respecto a la entrada → no cerrar por error.
          if (dir === 'PUT' ? stop <= entryStock : stop >= entryStock) continue;
        }
        if (spot == null) continue;
        hit = dir === 'PUT' ? spot >= stop : spot <= stop;
        trigger = `spot $${spot.toFixed(2)}`;
      } else {
        const entryPremium = Number(t.entryPrice ?? t.premium);
        if (Number.isFinite(entryPremium) && stop >= entryPremium) continue;
        if (mark == null) continue;
        hit = mark <= stop;
        trigger = `prima $${mark.toFixed(2)}`;
      }

      if (!hit || mark == null) continue;

      stopAttempts.current.add(t.id);
      const patch = {
        status: 'CLOSED',
        exitPrice: mark,
        outcome: 'LOSS',
        exitDate,
        notes: t.notes
          ? `${t.notes}\nCierre automático por stop (SL): ${trigger} tocó $${stop.toFixed(2)}.`
          : `Cierre automático por stop (SL): ${trigger} tocó $${stop.toFixed(2)}.`,
      };

      if (isLocalTrade(t)) {
        updateLocalTrade(t.id, patch);
        closedCount += 1;
      } else {
        try {
          const res = await fetch(`/api/trade-journal/${t.id}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(patch),
          });
          if (res.ok) closedCount += 1;
        } catch {}
      }
    }

    if (closedCount > 0) {
      setAutoCloseNotice(`${closedCount} ${closedCount === 1 ? 'trade cerrado' : 'trades cerrados'} automáticamente por stop (SL).`);
    }
    return closedCount > 0;
  };

  const load = async () => {
    setLoading(true);
    try {
      const [trRes, stRes] = await Promise.allSettled([
        fetch('/api/trade-journal?status=ALL&limit=300').then((r) => r.json()),
        fetch('/api/trade-journal/stats').then((r) => r.json()),
      ]);
      let serverTrades: any[] = [];
      let serverStats: any = null;
      if (trRes.status === 'fulfilled') serverTrades = trRes.value?.trades || [];
      if (stRes.status === 'fulfilled') serverStats = stRes.value;
      const localTrades = loadLocal();
      const all = [...serverTrades, ...localTrades].sort((a,b) => new Date(b.entryDate || b.createdAt).getTime() - new Date(a.entryDate || a.createdAt).getTime());
      setTrades(all);
      const liveQuotes = await fetchQuotes(all);
      if (await autoCloseStops(all, liveQuotes)) {
        setLoading(false);
        return load();
      }
      // Recomputar siempre desde los trades combinados (servidor + localStorage),
      // porque el endpoint de stats no ve los trades guardados localmente.
      const closed = all.filter(isClosedTrade);
      let wins=0,losses=0,be=0,totalPnl=0;
      let sumWin=0,sumLoss=0,winCount=0,lossCount=0,grossWin=0,grossLoss=0;
      for (const t of closed) {
        const result = tradeResult(t);
        if (result === 'WIN') wins++;
        else if (result === 'LOSS') losses++;
        else if (result === 'BE') be++;
        const qty = Number(t.qty||1);
        const entry = t.entryPrice != null ? Number(t.entryPrice) : t.premium != null ? Number(t.premium) : null;
        const exit = t.exitPrice != null ? Number(t.exitPrice) : null;
        if (entry != null && exit != null) {
          const pnl = (exit-entry)*qty*100;
          totalPnl += pnl;
          if (pnl > 0) { sumWin += pnl; grossWin += pnl; winCount++; }
          if (pnl < 0) { sumLoss += Math.abs(pnl); grossLoss += Math.abs(pnl); lossCount++; }
        }
      }
      const denom = wins+losses;
      const winRate = denom>0 ? (wins/denom)*100 : 0;
      const avgWin = winCount>0 ? sumWin/winCount : 0;
      const avgLoss = lossCount>0 ? sumLoss/lossCount : 0;
      const totalResolved = wins+losses+be;
      const expectancy = totalResolved>0 ? (winRate/100)*avgWin - (losses/totalResolved)*avgLoss : 0;
      const profitFactor = grossLoss>0 ? grossWin/grossLoss : grossWin>0 ? null : 0;
      const base = serverStats || {};
      setStats({
        ...base,
        totalTrades: all.length,
        open: all.filter((t:any)=>!isClosedTrade(t)).length,
        closed: closed.length,
        wins, losses, be,
        winRate,
        totalPnl,
        avgWin,
        avgLoss,
        expectancy,
        profitFactor,
        byMonth: base.byMonth || [],
        bySymbol: base.bySymbol || [],
      });
    } catch (e) {
      console.error(e);
      const localTrades = loadLocal();
      setTrades(localTrades);
      fetchQuotes(localTrades);
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const addTrade = async () => {
    const payload: any = { ...form, entryPrice: form.entryPrice ? Number(form.entryPrice) : null, target: form.target ? Number(form.target) : null, stop: form.stop ? Number(form.stop) : null, qty: Number(form.qty) || 1, source: 'manual' };
    let ok = false;
    try {
      const res = await fetch('/api/trade-journal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      ok = res.ok;
    } catch {}
    if (!ok) {
      // Sin servidor/DB: guardar localmente para no perder el trade.
      addLocalTrade({
        id: 'local-' + Date.now(),
        source: 'manual',
        symbol: String(form.symbol || '').toUpperCase(),
        direction: form.direction,
        status: 'OPEN',
        entryDate: new Date().toISOString(),
        entryPrice: payload.entryPrice,
        qty: payload.qty,
        contractType: form.direction,
        target: payload.target,
        stop: payload.stop,
        notes: form.notes || '',
        createdAt: new Date().toISOString(),
        userId: 'local',
      });
    }
    setModal(false);
    setForm({ symbol: '', direction: 'CALL', qty: 1, entryPrice: '', target: '', stop: '', notes: '' });
    load();
  };

  const openCloseModal = (t: Trade) => {
    const closed = isClosedTrade(t);
    const mark = quotes[contractKey(t)]?.price ?? null;
    setCloseModal(t);
    setCloseForm({
      exitPrice: t.exitPrice != null
        ? String(Number(t.exitPrice))
        : mark != null ? mark.toFixed(2) : '',
      outcome: t.outcome || 'WIN',
      notes: '',
    });
  };

  const closeTrade = async () => {
    if (!closeModal) return;
    const alreadyClosed = isClosedTrade(closeModal);
    const mark = quotes[contractKey(closeModal)]?.price ?? null;
    const exitPrice = closeForm.exitPrice ? Number(closeForm.exitPrice) : mark;
    if (exitPrice == null || !Number.isFinite(exitPrice)) {
      alert('Introduce el precio de salida: sin él no se puede calcular el P&L del trade.');
      return;
    }
    const patch: any = {
      status: 'CLOSED',
      exitPrice,
      outcome: closeForm.outcome,
      notes: closeForm.notes || closeModal.notes,
    };
    // Al completar un trade ya cerrado se conserva su fecha de salida.
    if (!alreadyClosed || !closeModal.exitDate) {
      patch.exitDate = new Date().toISOString();
    }
    if (isLocalTrade(closeModal)) {
      updateLocalTrade(closeModal.id, patch);
    } else {
      try {
        const res = await fetch(`/api/trade-journal/${closeModal.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        if (!res.ok) alert('No se pudo cerrar el trade en el servidor. Inténtalo de nuevo.');
      } catch {
        alert('No se pudo cerrar el trade. Revisa tu conexión e inténtalo de nuevo.');
      }
    }
    setCloseModal(null);
    setCloseForm({ exitPrice: '', outcome: 'WIN', notes: '' });
    load();
  };

  const delTrade = async (trade: any) => {
    if (!confirm('¿Eliminar este trade del diario?')) return;
    if (isLocalTrade(trade)) {
      removeLocalTrade(trade.id);
    } else {
      try {
        await fetch(`/api/trade-journal/${trade.id}`, { method: 'DELETE' });
      } catch {}
    }
    load();
  };

  const tradePnl = (t: any): { pnl: number | null; mark: number | null; source?: string } => {
    const qty = Number(t.qty || 1);
    const entry = entryOf(t);
    if (isClosedTrade(t)) {
      const exit = t.exitPrice != null ? Number(t.exitPrice) : null;
      if (entry != null && exit != null) return { pnl: (exit - entry) * qty * 100, mark: exit };
      return { pnl: null, mark: null };
    }
    const q = quotes[contractKey(t)];
    const mark = q?.price ?? null;
    if (entry != null && mark != null) return { pnl: (mark - entry) * qty * 100, mark, source: q?.source };
    return { pnl: null, mark };
  };

  const openPnl = trades.reduce((sum, t) => {
    if (isClosedTrade(t)) return sum;
    const r = tradePnl(t);
    return r.pnl != null ? sum + r.pnl : sum;
  }, 0);
  const openCount = trades.filter((t) => !isClosedTrade(t)).length;
  const openQuoted = trades.filter((t) => !isClosedTrade(t) && tradePnl(t).pnl != null).length;
  const closedMissingExit = trades.filter((t) => isClosedTrade(t) && t.exitPrice == null).length;
  const visibleTrades =
    filter === 'ALL'
      ? trades
      : filter === 'OPEN'
        ? trades.filter((t) => !isClosedTrade(t))
        : filter === 'CLOSED'
          ? trades.filter((t) => isClosedTrade(t))
          : trades.filter((t) => tradeResult(t) === filter);

  if (!session) {
    return <div style={{ padding: 40, textAlign: 'center', color: C.textSecondary }}>Inicia sesión para llevar tu diario de trades.</div>;
  }

  return (
    <div style={{ maxWidth: 'min(1520px, 100%)', width: '100%', margin: '0 auto', padding: S.lg, boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: S.lg, flexWrap: 'wrap', gap: S.sm }}>
        <div>
          <h1 style={{ margin: 0, fontSize: F.sizeXxl, fontWeight: 800, color: C.textPrimary }}>Diario de Trades</h1>
          <p style={{ margin: '4px 0 0', color: C.textSecondary, fontSize: F.sizeSm }}>Lleva tus ejecuciones reales y calcula tu win rate</p>
        </div>
        <div style={{ display: 'flex', gap: S.sm, flexWrap: 'wrap' }}>
          <button onClick={() => load()} disabled={loading || quotesLoading} style={{ padding: '8px 14px', borderRadius: R.md, border: `1px solid ${C.border}`, background: 'transparent', color: C.textSecondary, fontWeight: 700, cursor: loading || quotesLoading ? 'default' : 'pointer', opacity: loading || quotesLoading ? 0.7 : 1 }}>{loading || quotesLoading ? 'Actualizando…' : 'Actualizar'}</button>
          <button onClick={() => setModal(true)} style={{ padding: '8px 14px', borderRadius: R.md, border: `1px solid ${C.accent}`, background: C.accent + '22', color: C.accent, fontWeight: 700, cursor: 'pointer' }}>+ Añadir trade</button>
        </div>
      </div>

      {autoCloseNotice && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: S.sm, marginBottom: S.md, padding: '9px 12px', borderRadius: R.md, border: `1px solid ${C.warningBorder ?? C.border}`, background: C.warningBg ?? C.bgElevated, color: C.warning ?? C.textSecondary, fontSize: F.sizeSm }}>
          <span>{autoCloseNotice}</span>
          <button onClick={() => setAutoCloseNotice(null)} style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer' }}>✕</button>
        </div>
      )}

      {closedMissingExit > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: S.sm, marginBottom: S.md, padding: '9px 12px', borderRadius: R.md, border: `1px solid ${C.warningBorder ?? C.border}`, background: C.warningBg ?? C.bgElevated, color: C.warning ?? C.textSecondary, fontSize: F.sizeSm }}>
          <span>
            {closedMissingExit} trade{closedMissingExit > 1 ? 's' : ''} cerrado{closedMissingExit > 1 ? 's' : ''} sin precio de salida: su P&L no se cuenta. Pulsa <strong>Completar salida</strong> en la fila para calcularlo.
          </span>
        </div>
      )}

      {stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: S.sm, marginBottom: S.lg }}>
          <Card label="Abiertos" value={stats.open ?? 0} />
          <Card label="Cerrados" value={stats.closed ?? 0} />
          <Card label="Ganados / Perdidos" value={`${stats.wins ?? 0} / ${stats.losses ?? 0}`} />
          <Card label="Win Rate" value={`${(stats.winRate ?? 0).toFixed ? (stats.winRate ?? 0).toFixed(1) : stats.winRate ?? 0}%`} color={(stats.winRate ?? 0) >= 50 ? '#22c55e' : '#f59e0b'} />
          <Card label="PnL Cerrado" value={fmtUsd(stats.totalPnl)} color={(stats.totalPnl || 0) >= 0 ? '#22c55e' : '#ef4444'} />
          <Card label={`PnL Abierto${openCount ? ` (${openQuoted}/${openCount})` : ''}`} value={fmtUsd(openPnl)} color={openPnl >= 0 ? '#22c55e' : '#ef4444'} />
          <Card label="Expectativa (R$ aprox)" value={fmtUsd(stats.expectancy)} />
          <Card label="Profit Factor" value={stats.profitFactor == null ? '∞' : Number(stats.profitFactor).toFixed(2)} />
        </div>
      )}

      <div style={{ display: 'flex', gap: 8, marginBottom: S.md }}>
        <Tab active={tab === 'trades'} onClick={() => setTab('trades')}>Trades</Tab>
        <Tab active={tab === 'stats'} onClick={() => setTab('stats')}>Reportes</Tab>
      </div>

      {tab === 'trades' && (
        <>
          <div style={{ display: 'flex', gap: 6, marginBottom: S.sm }}>
            {(['OPEN', 'CLOSED', 'ALL', 'WIN', 'LOSS'] as const).map((f) => (
              <button key={f} onClick={() => setFilter(f)} style={{ padding: '4px 10px', borderRadius: R.full, border: `1px solid ${filter === f ? C.accent : C.border}`, background: filter === f ? C.accent + '18' : 'transparent', color: filter === f ? (f === 'WIN' ? '#22c55e' : f === 'LOSS' ? '#ef4444' : C.accent) : C.textSecondary, fontSize: F.sizeXs, cursor: 'pointer' }}>{f === 'OPEN' ? 'Abiertos' : f === 'CLOSED' ? 'Cerrados' : f === 'WIN' ? 'Ganados' : f === 'LOSS' ? 'Perdidos' : 'Todos'}</button>
            ))}
          </div>
          <div style={{ overflowX: 'auto', border: `1px solid ${C.border}`, borderRadius: R.lg }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: F.sizeSm }}>
              <thead>
                <tr style={{ background: C.bgElevated }}>
                  <th style={th}>Fecha</th>
                  <th style={th}>Símbolo</th>
                  <th style={th}>Precio acción</th>
                  <th style={th}>Dirección</th>
                  <th style={th}>Qty</th>
                  <th style={th}>Entrada</th>
                  <th style={th} title="Nivel de la acción y prima estimada de la opción">tp/sl</th>
                  <th style={th}>Salida</th>
                  <th style={th} title={quotesLoading ? 'Actualizando precios…' : 'Mark-to-market (mid)'}>Actual</th>
                  <th style={th}>Estado</th>
                  <th style={th}>Resultado</th>
                  <th style={th}>PnL</th>
                  <th style={th}></th>
                </tr>
              </thead>
              <tbody>
                {visibleTrades.map((t) => {
                  const { pnl, mark, source } = tradePnl(t);
                  const isOpen = !isClosedTrade(t);
                  const spot = spotOf(t);
                  const stopNum = t.stop != null ? Number(t.stop) : null;
                  const pl = premiumLevels(t);
                  const dir = String(t.direction || t.contractType || 'CALL').toUpperCase();
                  const nearStop = isOpen && spot != null && stopNum != null && Number.isFinite(stopNum)
                    ? (dir === 'PUT' ? (stopNum - spot) / stopNum <= 0.01 : (spot - stopNum) / stopNum <= 0.01)
                    : false;
                  return (
                    <tr key={t.id} onClick={() => setDetailTrade(t)} style={{ borderTop: `1px solid ${C.border}`, cursor: 'pointer' }}>
                      <td style={td}>{new Date(t.entryDate).toLocaleDateString('es-ES')}</td>
                      <td style={{ ...td, fontWeight: 700, color: C.textPrimary }}>
                        <button onClick={(e) => { e.stopPropagation(); setDetailTrade(t); }} style={{ background: 'none', border: 'none', padding: 0, margin: 0, color: C.accent, fontWeight: 800, cursor: 'pointer', textDecoration: 'underline', textUnderlineOffset: 2 }}>{t.symbol}</button>
                      </td>
                      <td style={{ ...td, color: nearStop ? '#ef4444' : C.textSecondary, fontWeight: nearStop ? 700 : 400 }}>
                        {spot != null ? `$${spot.toFixed(2)}` : quotesLoading ? <span style={{ color: C.textMuted }}>…</span> : '—'}
                      </td>
                      <td style={{ ...td, color: t.direction === 'CALL' ? '#22c55e' : '#ef4444', fontWeight: 700 }}>{t.direction}</td>
                      <td style={td}>{t.qty}</td>
                      <td style={td}>{t.entryPrice != null ? `$${Number(t.entryPrice).toFixed(2)}` : t.premium != null ? `$${Number(t.premium).toFixed(2)}` : '—'}</td>
                      <td style={td}>
                        <span style={{ color: C.positive }}>{levelText('tp', t.target, pl?.target)}</span>
                        {' · '}
                        <span style={{ color: C.negative }}>{levelText('sl', t.stop, pl?.stop)}</span>
                      </td>
                      <td style={td}>{t.exitPrice != null ? `$${Number(t.exitPrice).toFixed(2)}` : '—'}</td>
                      <td style={td}>
                        {isOpen && mark != null
                          ? <span title={source === 'intrinsic' ? 'Valor intrínseco (vencido)' : source === 'last' ? 'Último precio' : 'Mid (bid/ask)'}>${mark.toFixed(2)}{source === 'intrinsic' ? ' (intr.)' : ''}</span>
                          : isOpen && quotesLoading ? <span style={{ color: C.textMuted }}>…</span> : '—'}
                      </td>
                      <td style={td}>{isOpen ? <span style={{ color: '#f59e0b' }}>ABIERTO</span> : <span style={{ color: C.textSecondary }}>CERRADO</span>}</td>
                      <td style={td}>{tradeResult(t) || t.outcome || '—'}</td>
                      <td style={{ ...td, color: pnl == null ? C.textMuted : pnl >= 0 ? '#22c55e' : '#ef4444', fontWeight: 700 }}>
                        {pnl == null ? '—' : fmtUsd(pnl)}
                        {isOpen && pnl != null && <span style={{ marginLeft: 6, fontSize: F.sizeXs, color: C.textMuted, fontWeight: 500 }}>abierto</span>}
                      </td>
                      <td style={td}>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {!isClosedTrade(t) && <button onClick={(e) => { e.stopPropagation(); openCloseModal(t); }} style={{ border: `1px solid ${C.border}`, background: 'transparent', color: C.textPrimary, borderRadius: R.sm, padding: '2px 8px', cursor: 'pointer' }}>Cerrar</button>}
                          {isClosedTrade(t) && t.exitPrice == null && <button onClick={(e) => { e.stopPropagation(); openCloseModal(t); }} title="Añadir el precio de salida para calcular el P&L" style={{ border: `1px solid ${C.accent}`, background: C.accent + '18', color: C.accent, borderRadius: R.sm, padding: '2px 8px', cursor: 'pointer', fontWeight: 700 }}>Completar salida</button>}
                          <button onClick={(e) => { e.stopPropagation(); delTrade(t); }} style={{ border: `1px solid ${C.border}`, background: 'transparent', color: '#ef4444', borderRadius: R.sm, padding: '2px 8px', cursor: 'pointer' }}>Borrar</button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {visibleTrades.length === 0 && !loading && <div style={{ padding: 20, textAlign: 'center', color: C.textMuted }}>Sin trades {filter === 'ALL' ? 'todavía. Añade uno manual o desde Trade Picks.' : `en estado ${filter === 'OPEN' ? 'abierto' : 'cerrado'}.`}</div>}
          </div>
        </>
      )}

      {tab === 'stats' && stats && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: S.md }}>
          <div style={{ border: `1px solid ${C.border}`, borderRadius: R.lg, padding: S.md }}>
            <div style={{ fontWeight: 800, color: C.textPrimary, marginBottom: S.sm }}>Por mes</div>
            <table style={{ width: '100%', fontSize: F.sizeSm }}>
              <thead><tr><th style={th2}>Mes</th><th style={th2}>Trades</th><th style={th2}>Ganados</th><th style={th2}>PnL</th></tr></thead>
              <tbody>
                {stats.byMonth.map((m: any) => (
                  <tr key={m.month}><td style={td2}>{m.month}</td><td style={td2}>{m.trades}</td><td style={td2}>{m.wins}</td><td style={{ ...td2, color: m.pnl >= 0 ? '#22c55e' : '#ef4444' }}>{fmtUsd(m.pnl)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ border: `1px solid ${C.border}`, borderRadius: R.lg, padding: S.md }}>
            <div style={{ fontWeight: 800, color: C.textPrimary, marginBottom: S.sm }}>Mejores por símbolo</div>
            <table style={{ width: '100%', fontSize: F.sizeSm }}>
              <thead><tr><th style={th2}>Símbolo</th><th style={th2}>Trades</th><th style={th2}>Ganados</th><th style={th2}>PnL</th></tr></thead>
              <tbody>
                {stats.bySymbol.map((s: any) => (
                  <tr key={s.symbol}><td style={{ ...td2, fontWeight: 700 }}>{s.symbol}</td><td style={td2}>{s.trades}</td><td style={td2}>{s.wins}</td><td style={{ ...td2, color: s.pnl >= 0 ? '#22c55e' : '#ef4444' }}>{fmtUsd(s.pnl)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {modal && (
        <Modal title="Añadir trade manual" onClose={() => setModal(false)}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: S.sm }}>
            <Field label="Símbolo"><input value={form.symbol} onChange={(e) => setForm({ ...form, symbol: e.target.value.toUpperCase() })} style={inp} placeholder="TSLA" /></Field>
            <Field label="Dirección"><select value={form.direction} onChange={(e) => setForm({ ...form, direction: e.target.value })} style={inp}><option value="CALL">CALL</option><option value="PUT">PUT</option></select></Field>
            <Field label="Cantidad"><input type="number" value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} style={inp} /></Field>
            <Field label="Precio entrada (contrato)"><input type="number" step="0.01" value={form.entryPrice} onChange={(e) => setForm({ ...form, entryPrice: e.target.value })} style={inp} placeholder="2.50" /></Field>
            <Field label="Target"><input type="number" step="0.01" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} style={inp} /></Field>
            <Field label="Stop"><input type="number" step="0.01" value={form.stop} onChange={(e) => setForm({ ...form, stop: e.target.value })} style={inp} /></Field>
          </div>
          <Field label="Notas"><textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} style={{ ...inp, minHeight: 60 }} /></Field>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button onClick={() => setModal(false)} style={btnGhost}>Cancelar</button>
            <button onClick={addTrade} style={btnAccent}>Guardar</button>
          </div>
        </Modal>
      )}

      {closeModal && (
        <Modal title={isClosedTrade(closeModal) ? 'Completar salida' : 'Cerrar trade'} onClose={() => setCloseModal(null)}>
          <div style={{ color: C.textSecondary, fontSize: F.sizeSm, marginBottom: S.sm }}>
            {closeModal.symbol} {closeModal.direction} · Entrada {entryOf(closeModal) != null ? `$${Number(entryOf(closeModal)).toFixed(2)}` : '—'}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: S.sm }}>
            <Field label="Precio salida (contrato)"><input type="number" step="0.01" value={closeForm.exitPrice} onChange={(e) => setCloseForm({ ...closeForm, exitPrice: e.target.value })} style={inp} /></Field>
            <Field label="Resultado"><select value={closeForm.outcome} onChange={(e) => setCloseForm({ ...closeForm, outcome: e.target.value })} style={inp}><option value="WIN">WIN</option><option value="LOSS">LOSS</option><option value="BE">BREAK EVEN</option><option value="EXPIRED">EXPIRADO</option></select></Field>
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button onClick={() => setCloseModal(null)} style={btnGhost}>Cancelar</button>
            <button onClick={closeTrade} style={btnAccent}>{isClosedTrade(closeModal) ? 'Guardar salida' : 'Cerrar trade'}</button>
          </div>
        </Modal>
      )}

      {detailTrade && (
        <TradeDetailModal
          trade={detailTrade}
          quote={quotes[contractKey(detailTrade)]}
          onClose={() => setDetailTrade(null)}
          onCloseTrade={() => { setDetailTrade(null); openCloseModal(detailTrade); }}
          onDelete={() => { const t = detailTrade; setDetailTrade(null); delTrade(t); }}
        />
      )}
    </div>
  );
}

const th: any = { textAlign: 'left', padding: '8px 10px', color: C.textMuted, fontSize: F.sizeXs, fontWeight: 600 };
const td: any = { padding: '8px 10px', color: C.textSecondary, borderTop: `1px solid ${C.border}` };
const th2: any = { textAlign: 'left', padding: '6px 8px', color: C.textMuted, fontSize: F.sizeXs };
const td2: any = { padding: '6px 8px', color: C.textSecondary };
const inp: any = { width: '100%', padding: '8px 10px', borderRadius: R.md, border: `1px solid ${C.border}`, background: C.bgInput, color: C.textPrimary, fontSize: F.sizeSm };
const btnGhost: any = { padding: '7px 12px', borderRadius: R.md, border: `1px solid ${C.border}`, background: 'transparent', color: C.textSecondary, cursor: 'pointer' };
const btnAccent: any = { padding: '7px 12px', borderRadius: R.md, border: `1px solid ${C.accent}`, background: C.accent + '22', color: C.accent, fontWeight: 700, cursor: 'pointer' };

function Card({ label, value, color }: any) {
  return <div style={{ border: `1px solid ${C.border}`, borderRadius: R.lg, padding: S.md }}>
    <div style={{ fontSize: F.sizeXs, color: C.textMuted }}>{label}</div>
    <div style={{ fontSize: F.sizeXl, fontWeight: 800, color: color || C.textPrimary, marginTop: 4 }}>{value}</div>
  </div>;
}
function Tab({ active, onClick, children }: any) {
  return <button onClick={onClick} style={{ padding: '6px 12px', borderRadius: R.md, border: `1px solid ${active ? C.accent : C.border}`, background: active ? C.accent + '18' : 'transparent', color: active ? C.accent : C.textSecondary, fontSize: F.sizeSm, cursor: 'pointer' }}>{children}</button>;
}
function Field({ label, children }: any) {
  return <label style={{ display: 'grid', gap: 4, fontSize: F.sizeXs, color: C.textMuted }}>{label}{children}</label>;
}
function Modal({ title, children, onClose }: any) {
  return <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100 }}>
    <div style={{ width: 'min(520px, 94vw)', background: C.bgCard, border: `1px solid ${C.border}`, borderRadius: R.lg, padding: S.lg }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: S.md }}>
        <div style={{ fontWeight: 800, color: C.textPrimary }}>{title}</div>
        <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: C.textMuted, cursor: 'pointer' }}>✕</button>
      </div>
      <div style={{ display: 'grid', gap: S.sm }}>{children}</div>
    </div>
  </div>;
}

function DetailRow({ label, value, color }: { label: string; value: any; color?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12, padding: '7px 0', borderBottom: `1px solid ${C.borderSubtle ?? C.border}` }}>
      <span style={{ fontSize: F.sizeXs, color: C.textMuted }}>{label}</span>
      <span style={{ fontSize: F.sizeSm, color: color || C.textPrimary, fontWeight: 600, textAlign: 'right', wordBreak: 'break-word' }}>{value ?? '—'}</span>
    </div>
  );
}

function TradeDetailModal({ trade: t, quote, onClose, onCloseTrade, onDelete }: { trade: any; quote?: ContractQuote; onClose: () => void; onCloseTrade: () => void; onDelete: () => void }) {
  const isOpen = !isClosedTrade(t);
  const entry = entryOf(t);
  const exit = t.exitPrice != null ? Number(t.exitPrice) : null;
  const mark = quote?.price ?? null;
  const qty = Number(t.qty || 1);
  const pnl = (() => {
    if (entry != null && exit != null) return (exit - entry) * qty * 100;
    if (isOpen && entry != null && mark != null) return (mark - entry) * qty * 100;
    return null;
  })();
  const result = tradeResult(t) || t.outcome || (isOpen ? 'ABIERTO' : '—');
  const snap = t.pickSnapshot || {};
  const pl = premiumLevels(t);
  const contract = snap.contract || {};
  const strike = t.contractStrike ?? contract.strike;
  const expiry = t.contractExpiry ?? contract.expiration;
  const dirColor = t.direction === 'CALL' ? '#22c55e' : t.direction === 'PUT' ? '#ef4444' : C.textPrimary;
  const resultColor = result === 'WIN' ? '#22c55e' : result === 'LOSS' ? '#ef4444' : result === 'ABIERTO' ? '#f59e0b' : C.textSecondary;
  const contractLabel = (strike != null || expiry)
    ? `${t.symbol} ${expiry ? fmtDateOnly(expiry) : ''} ${strike != null ? `$${Number(strike).toFixed(2)}` : ''} ${String(t.contractType || t.direction || '').toUpperCase()}`.trim()
    : `${t.symbol} ${String(t.direction || '').toUpperCase()}`;

  return (
    <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 120 }} onClick={onClose}>
      <div style={{ width: 'min(680px, 95vw)', maxHeight: '88vh', overflowY: 'auto', background: C.bgCard, border: `1px solid ${C.border}`, borderRadius: R.lg, padding: S.lg }} onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, marginBottom: S.md }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: F.sizeXl, fontWeight: 900, color: C.textPrimary }}>{t.symbol}</span>
              <span style={{ fontSize: F.sizeSm, fontWeight: 800, color: dirColor }}>{String(t.direction || '').toUpperCase()}</span>
              <span style={{ padding: '2px 8px', borderRadius: R.full, fontSize: F.sizeXs, fontWeight: 700, color: resultColor, background: resultColor + '1a', border: `1px solid ${resultColor}44` }}>{result}</span>
            </div>
            <div style={{ marginTop: 4, fontSize: F.sizeSm, color: C.textSecondary }}>{contractLabel}</div>
          </div>
          <button onClick={onClose} style={{ background: 'transparent', border: 'none', color: C.textMuted, cursor: 'pointer', fontSize: 18 }}>✕</button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: S.sm, marginBottom: S.md }}>
          <Card label="P&L" value={pnl == null ? '—' : fmtUsd(pnl)} color={pnl == null ? undefined : pnl >= 0 ? '#22c55e' : '#ef4444'} />
          <Card label="Precio acción" value={quote?.spot != null ? fmtPrice(quote.spot) : '—'} />
          <Card label="Entrada" value={fmtPrice(entry)} />
          <Card label={isOpen ? 'Mark actual' : 'Salida'} value={fmtPrice(isOpen ? mark : exit)} />
          <Card label="R:R" value={t.riskReward != null ? String(t.riskReward) : '—'} />
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: S.md }}>
          <div style={{ border: `1px solid ${C.border}`, borderRadius: R.md, padding: S.md }}>
            <div style={{ fontSize: F.sizeSm, fontWeight: 800, color: C.textPrimary, marginBottom: 6 }}>Operación</div>
            <DetailRow label="Estado" value={isOpen ? 'ABIERTO' : 'CERRADO'} color={isOpen ? '#f59e0b' : C.textSecondary} />
            <DetailRow label="Fecha entrada" value={fmtDate(t.entryDate)} />
            <DetailRow label="Fecha salida" value={fmtDate(t.exitDate)} />
            <DetailRow label="Cantidad" value={qty} />
            <DetailRow label="Precio acción" value={quote?.spot != null ? fmtPrice(quote.spot) : '—'} />
            <DetailRow label="Precio entrada" value={fmtPrice(entry)} />
            <DetailRow label="Precio salida" value={fmtPrice(exit)} />
            <DetailRow label="tp" value={levelText('tp', t.target, pl?.target)} color={C.positive} />
            <DetailRow label="sl" value={levelText('sl', t.stop, pl?.stop)} color={C.negative} />
            <DetailRow label="Resultado" value={result} color={resultColor} />
            <DetailRow label="Fuente" value={t.source || '—'} />
          </div>
          <div style={{ border: `1px solid ${C.border}`, borderRadius: R.md, padding: S.md }}>
            <div style={{ fontSize: F.sizeSm, fontWeight: 800, color: C.textPrimary, marginBottom: 6 }}>Contrato / Setup</div>
            <DetailRow label="Contrato" value={contractLabel} />
            <DetailRow label="Strike" value={strike != null ? fmtPrice(strike) : '—'} />
            <DetailRow label="Expiración" value={expiry ? fmtDateOnly(expiry) : '—'} />
            <DetailRow label="Tipo" value={String(t.contractType || t.direction || '—').toUpperCase()} color={dirColor} />
            <DetailRow label="Prima (contrato)" value={fmtPrice(t.premium ?? contract.premium)} />
            <DetailRow label="Bid / Ask" value={(contract.bid != null || contract.ask != null) ? `${fmtPrice(contract.bid)} / ${fmtPrice(contract.ask)}` : '—'} />
            <DetailRow label="Delta" value={contract.delta != null ? Number(contract.delta).toFixed(3) : '—'} />
            <DetailRow label="IV" value={contract.iv != null ? `${(Number(contract.iv) * (Number(contract.iv) <= 3 ? 100 : 1)).toFixed(1)}%` : '—'} />
            <DetailRow label="Setup" value={snap.setupState || '—'} />
            <DetailRow label="Score" value={snap.score != null ? Number(snap.score).toFixed(1) : '—'} />
            <DetailRow label="Entrada subyacente" value={fmtPrice(snap.entry)} />
          </div>
        </div>

        {(t.notes || contract.symbol) && (
          <div style={{ marginTop: S.md, border: `1px solid ${C.border}`, borderRadius: R.md, padding: S.md }}>
            <div style={{ fontSize: F.sizeSm, fontWeight: 800, color: C.textPrimary, marginBottom: 6 }}>Notas</div>
            <div style={{ fontSize: F.sizeSm, color: C.textSecondary, whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>{t.notes || '—'}</div>
          </div>
        )}

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: S.lg, flexWrap: 'wrap' }}>
          <button onClick={onDelete} style={{ ...btnGhost, color: '#ef4444', borderColor: '#ef444455' }}>Borrar</button>
          {isOpen && <button onClick={onCloseTrade} style={btnAccent}>Cerrar trade</button>}
          <button onClick={onClose} style={btnGhost}>Cerrar detalle</button>
        </div>
      </div>
    </div>
  );
}
