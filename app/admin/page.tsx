"use client";

import { useEffect, useMemo, useState } from "react";
import { useSession, signIn, signOut } from "next-auth/react";
import { colors as C, font as F, radius as R } from "@/src/utils/webTheme";
import AdminReport from "@/components/admin/AdminReport";
import type { FunnelSnapshot } from "@/src/lib/analytics/funnel";
import type { AdminAccountCounts } from "@/src/lib/analytics/report";

interface UserRow {
  id: string;
  email: string | null;
  name: string | null;
  plan: string;
  status: string;
  trialDaysLeft: number | null;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
}

const PLAN_BADGES: Record<string, { label: string; color: string; bg: string; border: string }> = {
  free: { label: "Free", color: C.textMuted, bg: "rgba(255,255,255,0.04)", border: C.border },
  pro: { label: "Pro", color: "#a78bfa", bg: "rgba(124,58,237,0.14)", border: "rgba(124,58,237,0.35)" },
  elite: { label: "Elite", color: "#fbbf24", bg: "rgba(245,158,11,0.14)", border: "rgba(245,158,11,0.35)" },
  enterprise: { label: "Enterprise", color: "#6ee7b7", bg: "rgba(16,185,129,0.14)", border: "rgba(16,185,129,0.35)" },
};

const QUICK_ACTIONS = [
  { plan: "elite", trial: false, lifetime: true, label: "Lifetime" },
  { plan: "elite", trial: true, lifetime: false, label: "Trial 1m" },
  { plan: "elite", trial: false, lifetime: false, label: "Elite" },
  { plan: "pro", trial: false, lifetime: false, label: "Pro" },
  { plan: "free", trial: false, lifetime: false, label: "Free" },
];

const EMPTY_SUMMARY: AdminAccountCounts = { totalUsers: 0, trialActive: 0, paidActive: 0, free: 0 };

function PlanBadge({ plan, status }: { plan: string; status?: string }) {
  const lifetime = status === "lifetime";
  const badge = lifetime
    ? { label: "Lifetime", color: C.positive, bg: C.positiveBg, border: C.positiveBorder }
    : PLAN_BADGES[plan] ?? PLAN_BADGES.free;
  return (
    <span style={{
      display: "inline-flex", alignItems: "center",
      padding: "3px 9px", borderRadius: R.full, fontSize: 10.5, fontWeight: 800,
      color: badge.color, background: badge.bg, border: `1px solid ${badge.border}`,
    }}>
      {badge.label}
    </span>
  );
}

export default function AdminPage() {
  const { data: session, status } = useSession();
  const [checking, setChecking] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [checkError, setCheckError] = useState<string | null>(null);

  const [users, setUsers] = useState<UserRow[]>([]);
  const [summary, setSummary] = useState<AdminAccountCounts>(EMPTY_SUMMARY);
  const [search, setSearch] = useState("");
  const [searchLoading, setSearchLoading] = useState(false);
  const [applying, setApplying] = useState<string | null>(null);
  const [flash, setFlash] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const [formEmail, setFormEmail] = useState("");
  const [formPlan, setFormPlan] = useState("elite");
  const [formTrial, setFormTrial] = useState(true);
  const [formLifetime, setFormLifetime] = useState(false);
  const [formDays, setFormDays] = useState(30);
  const [formLoading, setFormLoading] = useState(false);

  const [funnelDays, setFunnelDays] = useState(7);
  const [funnel, setFunnel] = useState<FunnelSnapshot | null>(null);
  const [funnelLoading, setFunnelLoading] = useState(false);
  const [funnelError, setFunnelError] = useState<string | null>(null);

  async function loadFunnel(days = funnelDays, options: { silent?: boolean } = {}) {
    const silent = options.silent === true;
    if (!silent) {
      setFunnelLoading(true);
      setFunnelError(null);
    }
    try {
      const res = await fetch(`/api/v1/admin/funnel?days=${days}`, { cache: "no-store" });
      const data = await res.json().catch(() => null);
      if (!res.ok) throw new Error(data?.error || `HTTP ${res.status}`);
      setFunnel(data);
      if (silent) setFunnelError(null);
    } catch (err: any) {
      if (!silent) setFunnelError(err?.message || "Error de red");
    } finally {
      if (!silent) setFunnelLoading(false);
    }
  }

  async function loadUsers() {
    try {
      const res = await fetch("/api/v1/admin/users");
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users ?? []);
        if (data.summary) setSummary(data.summary);
      }
    } catch {
      /* ignore */
    }
  }

  useEffect(() => {
    if (status !== "authenticated") {
      setChecking(false);
      return;
    }
    setChecking(true);
    (async () => {
      try {
        setSessionEmail(session?.user?.email ?? null);
        const res = await fetch("/api/v1/admin/set-plan");
        const data = await res.json();
        setIsAdmin(!!data.isAdmin);
        if (data.email) setSessionEmail(data.email);
        if (!res.ok) setCheckError(`HTTP ${res.status}`);
        if (data.isAdmin) await loadUsers();
      } catch (err: any) {
        setIsAdmin(false);
        setCheckError(err?.message || "Error de red");
      } finally {
        setChecking(false);
      }
    })();
  }, [status, session?.user?.email]);

  useEffect(() => {
    if (isAdmin) loadFunnel(funnelDays);
  }, [isAdmin, funnelDays]);

  // Auto-refresco silencioso del funnel (60s + al volver a la pestaña).
  useEffect(() => {
    if (!isAdmin) return;
    const refreshSilently = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      loadFunnel(funnelDays, { silent: true });
    };
    const interval = window.setInterval(refreshSilently, 60_000);
    window.addEventListener("focus", refreshSilently);
    document.addEventListener("visibilitychange", refreshSilently);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", refreshSilently);
      document.removeEventListener("visibilitychange", refreshSilently);
    };
  }, [isAdmin, funnelDays]);

  const trialUsers = useMemo(() => users.filter((u) => u.status === "trial"), [users]);

  async function doApply(email: string, plan: string, trial: boolean, days = 30, lifetime = false) {
    setApplying(email);
    setFlash(null);
    try {
      const res = await fetch("/api/v1/admin/set-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, plan, trial, days, lifetime }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFlash({ type: "err", text: data.error || "Error" });
      } else {
        const suffix = data.lifetime
          ? " · Lifetime activo"
          : data.status === "trial"
            ? ` · Trial de ${days}d (quedan ${data.daysLeft} días)`
            : "";
        setFlash({ type: "ok", text: `Plan ${data.plan.toUpperCase()} aplicado a ${data.email}${suffix}` });
      }
    } catch (err: any) {
      setFlash({ type: "err", text: err?.message || "Error de red" });
    } finally {
      setApplying(null);
      await loadUsers();
    }
  }

  async function applyFromForm() {
    if (!formEmail) return;
    setFormLoading(true);
    try {
      await doApply(formEmail, formPlan, formTrial, formDays, formLifetime);
    } finally {
      setFormLoading(false);
    }
  }

  async function doSearch() {
    setSearchLoading(true);
    try {
      const res = await fetch(`/api/v1/admin/users${search ? `?q=${encodeURIComponent(search)}` : ""}`);
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users ?? []);
        if (data.summary) setSummary(data.summary);
      }
    } finally {
      setSearchLoading(false);
    }
  }

  if (status === "loading" || (status === "authenticated" && checking)) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: C.bg, color: C.textSecondary, fontFamily: F.family }}>
        Verificando...
      </div>
    );
  }

  if (status === "unauthenticated") {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: C.bg, color: C.textSecondary, fontFamily: F.family, flexDirection: "column", gap: 16, padding: 24, textAlign: "center" }}>
        <div style={{ fontSize: 40 }}>🔐</div>
        <h1 style={{ color: C.textPrimary, fontSize: 26, margin: 0 }}>Panel de Administración</h1>
        <p style={{ margin: 0, maxWidth: 380, fontSize: 14, color: C.textMuted, lineHeight: 1.5 }}>
          Este es un área restringida. Inicia sesión con tu cuenta de administrador para continuar.
        </p>
        <button
          onClick={() => signIn("google", { callbackUrl: "/admin" })}
          style={{ marginTop: 8, padding: "12px 24px", borderRadius: 12, cursor: "pointer", background: C.accent, color: C.bg, border: "none", fontWeight: 800, fontSize: 15 }}
        >
          Iniciar sesión con Google
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: C.bg, color: C.negative, fontFamily: F.family, flexDirection: "column", gap: 8, padding: 24, textAlign: "center" }}>
        <div>No autorizado — no eres administrador.</div>
        <div style={{ color: C.textSecondary, fontSize: 13 }}>
          Email de tu sesión: <strong style={{ color: sessionEmail ? C.textPrimary : C.negative }}>{sessionEmail ?? "(sin sesión)"}</strong>
        </div>
        {checkError && <div style={{ color: C.textMuted, fontSize: 12 }}>Estado del check: {checkError}</div>}
        <div style={{ color: C.textMuted, fontSize: 13 }}>
          Con este email no están habilitados permisos de administrador. Pulsa "Cambiar cuenta" e inicia con tu cuenta admin.
        </div>
        <button
          onClick={() => signOut({ callbackUrl: "/admin" })}
          style={{ marginTop: 8, padding: "8px 16px", borderRadius: 10, border: `1px solid ${C.border}`, background: C.bgElevated, color: C.textSecondary, cursor: "pointer" }}
        >
          Cambiar cuenta
        </button>
      </div>
    );
  }

  return (
    <div style={{
      minHeight: "100vh", color: C.textSecondary, fontFamily: F.family,
      background: `radial-gradient(1100px 420px at 12% -10%, ${C.accent}12, transparent 60%), radial-gradient(900px 380px at 100% 0%, ${C.info}0d, transparent 55%), ${C.bg}`,
      padding: "28px 18px 44px",
    }}>
      <div style={{ maxWidth: 1180, margin: "0 auto" }}>
        <header style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 18, flexWrap: "wrap", marginBottom: 22 }}>
          <div>
            <div style={{
              display: "inline-flex", alignItems: "center", gap: 7,
              padding: "4px 9px", borderRadius: R.full,
              background: C.accent12, border: `1px solid ${C.accentBorder}`,
              color: C.accentLight, fontSize: 9.5, fontWeight: 800, letterSpacing: ".12em",
            }}>
              ADMIN CONSOLE
            </div>
            <h1 style={{ margin: "9px 0 3px", color: C.textPrimary, fontSize: 32, lineHeight: 1.08, letterSpacing: "-.03em", fontWeight: 800 }}>
              Control room
            </h1>
            <p style={{ margin: 0, color: C.textMuted, fontSize: 13 }}>
              Adquisición, activación, retención y cuentas en un solo lugar.
            </p>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span style={{
              display: "inline-flex", alignItems: "center", gap: 7,
              padding: "7px 11px", borderRadius: R.full,
              background: C.bgCard, border: `1px solid ${C.border}`,
              color: C.textSecondary, fontSize: 11.5,
            }}>
              <span style={{ width: 7, height: 7, borderRadius: "50%", background: C.positive, boxShadow: `0 0 8px ${C.positive}` }} />
              {sessionEmail}
            </span>
            <button
              onClick={() => signOut()}
              style={{
                padding: "8px 13px", borderRadius: 10, cursor: "pointer",
                background: C.bgCard, border: `1px solid ${C.border}`,
                color: C.textSecondary, fontSize: 12, fontWeight: 600,
              }}
            >
              Cerrar sesión
            </button>
          </div>
        </header>

        {flash && (
          <div style={{
            marginBottom: 18, padding: "11px 14px", borderRadius: R.lg, fontSize: 13,
            background: flash.type === "ok" ? C.positiveBg : C.negativeBg,
            color: flash.type === "ok" ? C.positive : C.negative,
            border: `1px solid ${flash.type === "ok" ? C.positiveBorder : C.negativeBorder}`,
          }}>
            {flash.text}
          </div>
        )}

        <AdminReport
          funnel={funnel}
          accounts={summary}
          days={funnelDays}
          loading={funnelLoading}
          error={funnelError}
          onDaysChange={setFunnelDays}
          onRefresh={() => loadFunnel(funnelDays)}
        />

        <section style={{ marginTop: 18, padding: "17px 18px", borderRadius: R.xl, background: C.bgCard, border: `1px solid ${C.border}` }}>
          <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 12 }}>
            <div>
              <h2 style={{ margin: 0, color: C.textPrimary, fontSize: 16, fontWeight: 800 }}>Cuentas</h2>
              <p style={{ margin: "2px 0 0", color: C.textMuted, fontSize: 11.5 }}>Busca usuarios, ajusta su plan o revisa trials.</p>
            </div>
            <span style={{ color: C.textMuted, fontSize: 10.5 }}>{summary.totalUsers} usuarios · {summary.paidActive} de pago</span>
          </div>

          <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && doSearch()}
              placeholder="Buscar por email..."
              style={{
                flex: "1 1 240px", padding: "10px 12px", borderRadius: 10,
                background: C.bg, border: `1px solid ${C.border}`, color: C.textPrimary, fontSize: 13,
              }}
            />
            <button
              onClick={doSearch}
              disabled={searchLoading}
              style={{
                padding: "10px 17px", borderRadius: 10, cursor: searchLoading ? "not-allowed" : "pointer",
                background: C.gradientPrimary, color: C.bg, border: "none", fontWeight: 800,
                opacity: searchLoading ? 0.5 : 1, fontSize: 12.5,
              }}
            >
              {searchLoading ? "..." : "Buscar"}
            </button>
          </div>

          <div style={{ overflowX: "auto", border: `1px solid ${C.border}`, borderRadius: R.lg, background: C.bg }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 12, minWidth: 620 }}>
              <thead>
                <tr style={{ textAlign: "left", color: C.textMuted, fontSize: 10, textTransform: "uppercase", letterSpacing: ".05em" }}>
                  <th style={{ padding: "10px 13px" }}>Usuario</th>
                  <th style={{ padding: "10px 13px" }}>Plan</th>
                  <th style={{ padding: "10px 13px" }}>Trial</th>
                  <th style={{ padding: "10px 13px" }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 && (
                  <tr>
                    <td colSpan={4} style={{ padding: 22, textAlign: "center", color: C.textMuted }}>Sin usuarios que cumplan la búsqueda.</td>
                  </tr>
                )}
                {users.map((u) => {
                  const isTrial = u.status === "trial";
                  return (
                    <tr key={u.id} style={{ borderTop: `1px solid ${C.border}` }}>
                      <td style={{ padding: "11px 13px", color: C.textPrimary }}>
                        <div style={{ fontWeight: 600 }}>{u.email ?? "—"}</div>
                        {u.name && <div style={{ fontSize: 10.5, color: C.textMuted }}>{u.name}</div>}
                      </td>
                      <td style={{ padding: "11px 13px" }}><PlanBadge plan={u.plan} status={u.status} /></td>
                      <td style={{ padding: "11px 13px", color: C.textSecondary }}>
                        {isTrial ? (
                          <span style={{ color: C.warning, fontWeight: 700 }}>
                            {u.trialDaysLeft !== null && u.trialDaysLeft > 0 ? `${u.trialDaysLeft}d` : "expirado"}
                          </span>
                        ) : (
                          <span style={{ color: C.textMuted }}>—</span>
                        )}
                      </td>
                      <td style={{ padding: "11px 13px" }}>
                        <div style={{ display: "flex", gap: 5, flexWrap: "wrap" }}>
                          {QUICK_ACTIONS.map((a) => (
                            <button
                              key={a.label}
                              disabled={applying === u.email}
                              onClick={() => doApply(u.email!, a.plan, a.trial, 30, a.lifetime)}
                              style={{
                                padding: "4px 8px", borderRadius: 7, cursor: applying === u.email ? "wait" : "pointer",
                                background: a.trial ? C.warningBg : C.bgElevated,
                                border: `1px solid ${a.trial ? C.warningBorder : C.border}`,
                                color: a.trial ? C.warning : C.textSecondary, fontSize: 10.5, fontWeight: 600,
                                opacity: applying === u.email ? 0.5 : 1,
                              }}
                            >
                              {applying === u.email ? "..." : a.label}
                            </button>
                          ))}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(310px, 1fr))", gap: 14, marginTop: 18, alignItems: "start" }}>
          <section style={{ padding: "17px 18px", borderRadius: R.xl, background: C.bgCard, border: `1px solid ${C.border}` }}>
            <h2 style={{ margin: "0 0 12px", color: C.textPrimary, fontSize: 16, fontWeight: 800 }}>Otorgar plan</h2>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input
                value={formEmail}
                onChange={(e) => setFormEmail(e.target.value)}
                placeholder="usuario@correo.com"
                style={{
                  flex: "1 1 210px", padding: "10px 12px", borderRadius: 10,
                  background: C.bg, border: `1px solid ${C.border}`, color: C.textPrimary, fontSize: 13,
                }}
              />
              <select
                value={formPlan}
                onChange={(e) => setFormPlan(e.target.value)}
                disabled={formLifetime}
                style={{ padding: "10px 12px", borderRadius: 10, background: C.bg, border: `1px solid ${C.border}`, color: C.textPrimary, fontSize: 13, opacity: formLifetime ? 0.5 : 1 }}
              >
                {Object.keys(PLAN_BADGES).map((p) => (
                  <option key={p} value={p}>{PLAN_BADGES[p].label}</option>
                ))}
              </select>
              <button
                onClick={applyFromForm}
                disabled={formLoading || !formEmail}
                style={{
                  padding: "10px 16px", borderRadius: 10, cursor: !formEmail ? "not-allowed" : "pointer",
                  background: C.gradientPrimary, color: C.bg, border: "none", fontWeight: 800,
                  opacity: !formEmail ? 0.5 : 1, fontSize: 12.5,
                }}
              >
                {formLoading ? "..." : "Aplicar"}
              </button>
            </div>
            <label style={{ display: "flex", alignItems: "center", gap: 9, cursor: "pointer", marginTop: 12, flexWrap: "wrap" }}>
              <input
                type="checkbox"
                checked={formLifetime}
                onChange={(e) => {
                  setFormLifetime(e.target.checked);
                  if (e.target.checked) setFormTrial(false);
                }}
                style={{ width: 17, height: 17, accentColor: C.positive }}
              />
              <span style={{ fontSize: 12.5, color: C.positive, fontWeight: 700 }}>Lifetime (pago único)</span>
            </label>
            <label style={{ display: "flex", alignItems: "center", gap: 9, cursor: "pointer", marginTop: 10, flexWrap: "wrap" }}>
              <input
                type="checkbox"
                checked={formTrial}
                disabled={formLifetime}
                onChange={(e) => setFormTrial(e.target.checked)}
                style={{ width: 17, height: 17, accentColor: C.accent, opacity: formLifetime ? 0.5 : 1 }}
              />
              <span style={{ fontSize: 12.5, color: C.textPrimary }}>Como trial</span>
              {formTrial && (
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={formDays}
                  onChange={(e) => setFormDays(Number(e.target.value))}
                  style={{ width: 84, padding: "6px 9px", borderRadius: 8, background: C.bg, border: `1px solid ${C.border}`, color: C.textPrimary, fontSize: 12 }}
                />
              )}
              {formTrial && <span style={{ fontSize: 12, color: C.textMuted }}>días</span>}
            </label>
          </section>

          <section style={{ padding: "17px 18px", borderRadius: R.xl, background: C.bgCard, border: `1px solid ${C.border}` }}>
            <h2 style={{ margin: "0 0 12px", color: C.textPrimary, fontSize: 16, fontWeight: 800 }}>
              Trials activos <span style={{ color: C.warning }}>({summary.trialActive})</span>
            </h2>
            {trialUsers.length === 0 ? (
              <p style={{ margin: 0, color: C.textMuted, fontSize: 12.5 }}>No hay trials activos.</p>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: 7 }}>
                {trialUsers.map((u) => (
                  <div key={u.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "9px 11px", borderRadius: 10, background: C.bg, border: `1px solid ${C.border}`, flexWrap: "wrap" }}>
                    <div>
                      <div style={{ color: C.textPrimary, fontSize: 12.5, fontWeight: 600 }}>{u.email}</div>
                      <div style={{ fontSize: 10.5, color: C.textMuted }}>
                        {PLAN_BADGES[u.plan]?.label ?? u.plan}
                        {u.trialEndsAt && <> · hasta {new Date(u.trialEndsAt).toLocaleDateString("es-ES", { day: "2-digit", month: "short" })}</>}
                      </div>
                    </div>
                    <span style={{ padding: "3px 9px", borderRadius: R.full, fontSize: 10.5, fontWeight: 800, color: C.warning, background: C.warningBg, border: `1px solid ${C.warningBorder}` }}>
                      {u.trialDaysLeft !== null && u.trialDaysLeft > 0 ? `quedan ${u.trialDaysLeft}d` : "expirado"}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
