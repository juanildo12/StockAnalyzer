"use client";

import { useState, useEffect, useRef } from "react";
import { useSession, signIn } from "next-auth/react";
import { colors as C } from '@/src/utils/webTheme';

export default function BillingPage() {
  const [currentPlan, setCurrentPlan] = useState<string>("free");
  const [loading, setLoading] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [hoveredPlan, setHoveredPlan] = useState<string | null>(null);
  const [isTrial, setIsTrial] = useState(false);
  const [isLifetime, setIsLifetime] = useState(false);
  const [canManageBilling, setCanManageBilling] = useState(false);
  const [trialDaysLeft, setTrialDaysLeft] = useState<number | null>(null);
  const [trialEndsAt, setTrialEndsAt] = useState<string | null>(null);
  const [fullAccess, setFullAccess] = useState(false);
  const [provider, setProvider] = useState("lemonsqueezy");
  const { status, update } = useSession();
  const resumedUpgradeRef = useRef(false);

  const PLANS = [
    {
      id: "free",
      name: "Free",
      price: 0,
      tagline: "Ve la Señal",
      icon: "📊",
      gradient: `linear-gradient(135deg, ${C.bgElevated} 0%, ${C.bgElevated} 100%)`,
      accent: C.textMuted,
      features: [
        "5 puntuaciones de acciones/día",
        "Resumen matutino (30min de retraso)",
        "Screener básico",
        "3 espacios en lista de seguimiento",
        "2 alertas de precio",
        "Resumen del mercado",
        "Calendario de resultados",
      ],
    },
    {
      id: "pro",
      name: "Pro",
      price: 49,
      tagline: "Opera con IA",
      icon: "🤖",
      popular: true,
      gradient: `linear-gradient(135deg, ${C.accent} 0%, ${C.accentLight} 50%, ${C.info} 100%)`,
      accent: C.accentLight,
      features: [
        "Puntuaciones de acciones ilimitadas",
        "Análisis IA de acciones (veredicto + convicción)",
        "Coach de trading IA (chat ilimitado)",
        "Alertas inteligentes con envío por email",
        "Screener de breakout (multi-timeframe)",
        "Auto-compartir hits de TP (Twitter/LinkedIn/Discord)",
        "Suite completa de backtesting",
        "Resumen matutino en tiempo real",
        "50 en lista de seguimiento + 20 alertas activas",
        "Todos los 6 niveles de dificultad de entrenamiento",
        "120 req/min tasa de API",
      ],
    },
    {
      id: "elite",
      name: "Elite",
      price: 99,
      tagline: "Máxima Ventaja",
      icon: "⚡",
      gradient: `linear-gradient(135deg, ${C.warning} 0%, ${C.negative} 100%)`,
      accent: C.warning,
      features: [
        "Todo en Pro",
        "Análisis de opciones (12+ estrategias)",
        "Screener de opciones (IV, Greeks)",
        "Análisis de valor Graham",
        "Screeners de capital de trabajo net-net",
        "Datos enriquecidos (sentimiento, insider)",
        "Clasificación de señales ML (red neuronal)",
        "Rastreador de portafolio (P&L multi-posición)",
        "Estrategias de alerta personalizadas",
        "Alertas inteligentes ilimitadas + compartir en redes",
        "300 req/min tasa de API",
      ],
    },
    {
      id: "enterprise",
      name: "Enterprise",
      price: 0,
      tagline: "Plataforma como Infraestructura",
      icon: "🏢",
      customPricing: true,
      gradient: `linear-gradient(135deg, ${C.positive} 0%, ${C.positive} 100%)`,
      accent: C.positive,
      features: [
        "Todo en Elite",
        "API white-label",
        "Multi-asiento (hasta 20)",
        "Modelos de puntuación personalizados",
        "Exportación de datos históricos",
        "Soporte prioritario (SLA de 2h)",
        "Integraciones personalizadas (TradeStation, IBKR)",
        "Panel de cumplimiento",
        "Infraestructura dedicada",
      ],
    },
  ];

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("success") === "true") {
      setMessage("Subscription activated successfully!");
      void fetchSubscription();
      void update();
    }
    if (params.get("canceled") === "true") {
      setMessage("Subscription canceled.");
    }
  }, []);

  async function fetchSubscription() {
    try {
      const res = await fetch("/api/v1/payments/subscription");
      if (!res.ok) return null;
      const data = await res.json();
      setCurrentPlan(data.plan);
      setIsTrial(!!data.isTrial);
      setIsLifetime(!!data.isLifetime || data.status === "lifetime");
      setCanManageBilling(!!data.canManageBilling);
      setTrialDaysLeft(data.trialDaysLeft ?? null);
      setTrialEndsAt(data.trialEndsAt ?? null);
      setFullAccess(!!data.fullAccess);
      if (data.provider) setProvider(data.provider);
      return data;
    } catch (error) {
      console.error("Failed to fetch subscription:", error);
      return null;
    }
  }

  useEffect(() => {
    void fetchSubscription();
  }, []);

  async function handleUpgrade(planId: string) {
    const current = await fetchSubscription();
    if (current?.plan && (planHierarchy[current.plan] ?? 0) >= (planHierarchy[planId] ?? 0)) {
      setMessage(`${current.planName || current.plan} ya está activo; no es necesario pagar.`);
      return;
    }

    setLoading(planId);
    try {
      const res = await fetch("/api/v1/payments/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: planId }),
      });

      const data = await res.json().catch(() => ({}));
      if (res.status === 409) {
        setMessage(data?.error || "Tu plan ya está activo.");
        void fetchSubscription();
        return;
      }

      if (res.status === 401) {
        setMessage("Iniciando sesión con Google para continuar…");
        signIn("google", { callbackUrl: `/settings/billing?upgrade=${planId}` });
        return;
      }

      if (data.url) {
        window.location.href = data.url;
      } else {
        setMessage(data?.error || "Failed to create checkout session");
      }
    } catch (error) {
      setMessage("Something went wrong");
    } finally {
      setLoading(null);
    }
  }

  useEffect(() => {
    const upgrade = new URLSearchParams(window.location.search).get("upgrade");
    if (!upgrade || resumedUpgradeRef.current || status !== "authenticated") return;
    resumedUpgradeRef.current = true;
    window.history.replaceState({}, "", "/settings/billing");
    void handleUpgrade(upgrade);
  }, [status]);

  async function handleManage() {
    if (fullAccess) {
      setMessage("Tu cuenta tiene acceso total a la app; no necesitas portal de pago.");
      return;
    }
    if (isLifetime && !canManageBilling) {
      setMessage("Tu acceso es Founder Lifetime; no hay suscripción mensual que gestionar.");
      return;
    }
    setLoading("portal");
    try {
      const res = await fetch("/api/v1/payments/portal", {
        method: "POST",
      });

      const data = await res.json();
      if (data.url) {
        window.location.href = data.url;
      }
    } catch (error) {
      setMessage("Failed to open billing portal");
    } finally {
      setLoading(null);
    }
  }

  const planHierarchy: Record<string, number> = { free: 0, pro: 1, elite: 2, enterprise: 3 };
  const currentLevel = planHierarchy[currentPlan] ?? 0;
  const providerLabel = provider === 'lemonsqueezy' ? 'LemonSqueezy'
    : provider === 'whop' ? 'Whop'
    : provider === 'polar' ? 'Polar'
    : 'Creem';
  const positiveMessage = !!message && (
    message.includes("successfully") || message.includes("activo") || message.includes("acceso total")
  );

  return (
    <div style={{
      minHeight: "100vh",
      background: C.bg,
      color: C.textSecondary,
      fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
      padding: "40px 24px",
      position: "relative",
      overflow: "hidden",
    }}>
      {/* Background glow effects */}
      <div style={{
        position: "absolute", top: "-200px", left: "50%", transform: "translateX(-50%)",
        width: "800px", height: "600px",
        background: "radial-gradient(ellipse, rgba(124,58,237,0.08) 0%, transparent 70%)",
        pointerEvents: "none",
      }} />
      <div style={{
        position: "absolute", top: "50%", right: "-200px",
        width: "600px", height: "600px",
        background: "radial-gradient(ellipse, rgba(59,130,246,0.06) 0%, transparent 70%)",
        pointerEvents: "none",
      }} />

      <div style={{ maxWidth: "1200px", margin: "0 auto", position: "relative", zIndex: 1 }}>
        {/* Header */}
        <div style={{ textAlign: "center", marginBottom: "56px" }}>
          <div style={{
            display: "inline-flex", alignItems: "center", gap: "8px",
            padding: "6px 16px", borderRadius: "20px",
            background: "rgba(124,58,237,0.1)", border: "1px solid rgba(124,58,237,0.2)",
            fontSize: "12px", fontWeight: 600, color: C.accentLight,
            marginBottom: "20px", letterSpacing: "0.5px", textTransform: "uppercase",
          }}>
            <span style={{ width: "6px", height: "6px", borderRadius: "50%", background: C.accentLight }} />
            Planes
          </div>
          <h1 style={{
            fontSize: "48px", fontWeight: 800, margin: "0 0 12px",
            background: `linear-gradient(135deg, ${C.textPrimary} 0%, ${C.textMuted} 100%)`,
            WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
            lineHeight: 1.1, letterSpacing: "-1px",
          }}>
            Elige Tu Plan
          </h1>
          <p style={{
            fontSize: "18px", color: C.textMuted, maxWidth: "560px",
            margin: "0 auto", lineHeight: 1.6,
          }}>
            Herramientas para explorar y entender el mercado. Los planes premium amplían el acceso a datos y análisis.
          </p>
        </div>

        <a
          href="/lifetime"
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 18,
            marginBottom: 28,
            padding: "16px 20px",
            borderRadius: 14,
            border: `1px solid ${C.accentBorder}`,
            background: `linear-gradient(135deg, ${C.accentGlow}, ${C.infoBg})`,
            textDecoration: "none",
            flexWrap: "wrap",
          }}
        >
          <span>
            <span style={{ display: "block", color: C.textPrimary, fontSize: 14, fontWeight: 800 }}>
              Founder Lifetime · paga una vez
            </span>
            <span style={{ display: "block", color: C.textMuted, fontSize: 12, marginTop: 3 }}>
              Acceso Elite sin renovación mensual, con cupo real de fundador.
            </span>
          </span>
          <span style={{ color: C.accentLight, fontSize: 13, fontWeight: 800 }}>
            Ver oferta →
          </span>
        </a>

        {/* Messages */}
        {message && (
          <div style={{
            marginBottom: "32px", padding: "14px 20px",
            borderRadius: "12px",
            background: positiveMessage
              ? "rgba(16,185,129,0.1)" : "rgba(239,68,68,0.1)",
            border: `1px solid ${positiveMessage ? "rgba(16,185,129,0.3)" : "rgba(239,68,68,0.3)"}`,
            color: positiveMessage ? "#6ee7b7" : "#fca5a5",
            textAlign: "center", fontSize: "14px", fontWeight: 500,
            backdropFilter: "blur(10px)",
          }}>
            {message}
          </div>
        )}

        {/* Trial banner */}
        {isTrial && (
          <div style={{
            marginBottom: "28px", padding: "16px 22px", borderRadius: "14px",
            background: "rgba(245,158,11,0.1)",
            border: "1px solid rgba(245,158,11,0.35)",
            color: "#fbbf24", fontSize: "14px", fontWeight: 600,
            display: "flex", alignItems: "center", gap: "12px",
            flexWrap: "wrap",
          }}>
            <span style={{ fontSize: "22px" }}>🎁</span>
            <span>
              Estás en un <strong>TRIAL de 1 mes</strong> del plan <strong>Elite</strong>!
              {trialDaysLeft !== null && trialDaysLeft > 0 && (
                <span> Te quedan <strong>{trialDaysLeft} {trialDaysLeft === 1 ? "día" : "días"}</strong> de prueba.</span>
              )}
              {trialEndsAt && (
                <span style={{ opacity: 0.8 }}>
                  {" "}Finaliza el{" "}
                  {new Date(trialEndsAt).toLocaleDateString("es-ES", { day: "2-digit", month: "long", year: "numeric" })}.
                </span>
              )}
            </span>
            <span style={{ opacity: 0.75, fontWeight: 400, width: "100%", fontSize: "12px" }}>
              Al terminar el trial se mantendrá tu suscripción activa; si no tienes un pago asociado, tu cuenta volverá al plan Free.
            </span>
          </div>
        )}

        {isLifetime && (
          <div style={{
            marginBottom: "28px", padding: "16px 22px", borderRadius: "14px",
            background: "rgba(45,212,191,0.1)",
            border: "1px solid rgba(45,212,191,0.35)",
            color: "#5EEAD4", fontSize: "14px", fontWeight: 600,
            display: "flex", alignItems: "center", gap: "12px",
          }}>
            <span style={{ fontSize: "22px" }}>♾️</span>
            <span>Founder Lifetime activo. Tienes acceso Elite sin renovación mensual.</span>
          </div>
        )}

        {fullAccess && (
          <div style={{
            marginBottom: "28px", padding: "16px 22px", borderRadius: "14px",
            background: "rgba(16,185,129,0.1)",
            border: "1px solid rgba(16,185,129,0.35)",
            color: "#6ee7b7", fontSize: "14px", fontWeight: 600,
            display: "flex", alignItems: "center", gap: "12px",
          }}>
            <span style={{ fontSize: "22px" }}>🔓</span>
            <span>Tu cuenta tiene acceso total a la app. No necesitas pagar ni gestionar una suscripción.</span>
          </div>
        )}

        {/* Plan cards */}
        <div style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
          gap: "20px",
          alignItems: "start",
        }}>
          {PLANS.map((plan) => {
            const isActive = currentPlan === plan.id;
            const isDowngrade = planHierarchy[plan.id] < currentLevel;
            const isUpgrade = planHierarchy[plan.id] > currentLevel;
            const isHovered = hoveredPlan === plan.id;
            const isPopular = plan.popular;

            return (
              <div
                key={plan.id}
                onMouseEnter={() => setHoveredPlan(plan.id)}
                onMouseLeave={() => setHoveredPlan(null)}
                style={{
                  position: "relative",
                  borderRadius: "16px",
                  padding: "1px",
                  background: isActive
                    ? plan.gradient
                    : isPopular
                    ? "linear-gradient(135deg, rgba(124,58,237,0.5), rgba(99,102,241,0.3), rgba(59,130,246,0.5))"
                    : isHovered
                    ? "rgba(255,255,255,0.1)"
                    : "rgba(255,255,255,0.05)",
                  transition: "all 0.3s ease",
                  transform: isHovered ? "translateY(-4px)" : "none",
                  boxShadow: isActive
                    ? `0 0 30px ${plan.accent}30`
                    : isPopular
                    ? "0 0 40px rgba(124,58,237,0.15)"
                    : isHovered
                    ? "0 20px 60px rgba(0,0,0,0.4)"
                    : "0 4px 20px rgba(0,0,0,0.2)",
                }}
              >
                {/* Popular badge */}
                {isPopular && !isActive && (
                  <div style={{
                    position: "absolute", top: "-12px", left: "50%", transform: "translateX(-50%)",
                    padding: "4px 14px", borderRadius: "12px",
                    background: `linear-gradient(135deg, ${C.accent}, ${C.accentLight})`,
                    fontSize: "11px", fontWeight: 700, color: C.textPrimary,
                    letterSpacing: "0.8px", textTransform: "uppercase",
                    boxShadow: "0 4px 12px rgba(124,58,237,0.4)",
                    zIndex: 2,
                  }}>
                    MÁS POPULAR
                  </div>
                )}

                {/* Active badge */}
                {isActive && (
                  <div style={{
                    position: "absolute", top: "-12px", left: "50%", transform: "translateX(-50%)",
                    padding: "4px 14px", borderRadius: "12px",
                    background: plan.gradient,
                    fontSize: "11px", fontWeight: 700, color: C.textPrimary,
                    letterSpacing: "0.8px", textTransform: "uppercase",
                    boxShadow: `0 4px 12px ${plan.accent}40`,
                    zIndex: 2,
                  }}>
                    PLAN ACTUAL
                  </div>
                )}

                <div style={{
                  background: C.bgCard,
                  borderRadius: "15px",
                  padding: "32px 24px",
                  display: "flex",
                  flexDirection: "column",
                  height: "100%",
                }}>
                  {/* Plan header */}
                  <div style={{ textAlign: "center", marginBottom: "24px" }}>
                    <div style={{
                      fontSize: "32px", marginBottom: "12px",
                    }}>{plan.icon}</div>
                    <h3 style={{
                      fontSize: "20px", fontWeight: 700, color: C.textPrimary,
                      margin: "0 0 4px",
                    }}>{plan.name}</h3>
                    <p style={{
                      fontSize: "13px", color: C.textMuted, margin: 0,
                    }}>{plan.tagline}</p>
                  </div>

                  {/* Price */}
                  <div style={{
                    textAlign: "center", marginBottom: "28px",
                    padding: "16px 0",
                    borderTop: "1px solid rgba(255,255,255,0.05)",
                    borderBottom: "1px solid rgba(255,255,255,0.05)",
                  }}>
                    {plan.customPricing ? (
                      <div>
                        <span style={{ fontSize: "28px", fontWeight: 800, color: C.textPrimary }}>Personalizado</span>
                        <p style={{ fontSize: "12px", color: C.textMuted, margin: "4px 0 0" }}>Adaptado para tu equipo</p>
                      </div>
                    ) : (
                      <div>
                        <span style={{
                          fontSize: "44px", fontWeight: 800, color: C.textPrimary,
                          lineHeight: 1,
                        }}>${plan.price}</span>
                        <span style={{
                          fontSize: "16px", fontWeight: 500, color: C.textMuted,
                          marginLeft: "2px",
                        }}>/mo</span>
                      </div>
                    )}
                  </div>

                  {/* Features */}
                  <ul style={{
                    listStyle: "none", padding: 0, margin: 0,
                    flex: 1, marginBottom: "24px",
                  }}>
                    {plan.features.map((feature, i) => (
                      <li key={i} style={{
                        display: "flex", alignItems: "flex-start", gap: "10px",
                        padding: "7px 0",
                        fontSize: "13px", color: C.textSecondary, lineHeight: 1.4,
                      }}>
                        <svg
                          width="16" height="16" viewBox="0 0 16 16" fill="none"
                          style={{ flexShrink: 0, marginTop: "2px" }}
                        >
                          <circle cx="8" cy="8" r="8" fill={plan.accent} opacity="0.15" />
                          <path
                            d="M5 8l2 2 4-4"
                            stroke={plan.accent}
                            strokeWidth="1.5"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>

                  {/* CTA Button */}
                  {isActive ? (
                    <button
                      onClick={handleManage}
                      disabled={loading === "portal"}
                      style={{
                        width: "100%", padding: "13px 20px", borderRadius: "10px",
                        border: `1px solid ${plan.accent}40`,
                        background: `${plan.accent}15`,
                        color: plan.accent,
                        fontSize: "14px", fontWeight: 600,
                        cursor: "pointer",
                        transition: "all 0.2s ease",
                        letterSpacing: "0.3px",
                      }}
                    >
                      {loading === "portal" ? "Cargando..." : "Gestionar Plan"}
                    </button>
                  ) : plan.customPricing ? (
                    <button
                      onClick={() => window.location.href = "/contact"}
                      style={{
                        width: "100%", padding: "13px 20px", borderRadius: "10px",
                        border: "1px solid rgba(16,185,129,0.3)",
                        background: "rgba(16,185,129,0.1)",
                        color: C.positive,
                        fontSize: "14px", fontWeight: 600,
                        cursor: "pointer",
                        transition: "all 0.2s ease",
                      }}
                    >
                      Contactar Ventas
                    </button>
                  ) : isDowngrade ? (
                    <div>
                      <button
                        disabled
                        style={{
                          width: "100%", padding: "13px 20px", borderRadius: "10px",
                          border: "1px solid rgba(255,255,255,0.06)",
                          background: "rgba(255,255,255,0.02)",
                          color: C.textMuted,
                          fontSize: "14px", fontWeight: 600,
                          cursor: "not-allowed",
                        }}
                      >
                        Plan actual
                      </button>
                      <p style={{ margin: "8px 0 0", fontSize: "11px", color: C.textMuted, textAlign: "center" }}>
                        Para cambiar de plan, escríbenos desde /contact
                      </p>
                    </div>
                  ) : (
                    <button
                      onClick={() => handleUpgrade(plan.id)}
                      disabled={loading === plan.id}
                      style={{
                        width: "100%", padding: "13px 20px", borderRadius: "10px",
                        border: "none",
                        background: isPopular
                          ? `linear-gradient(135deg, ${C.accent}, ${C.accentLight}, ${C.info})`
                          : plan.gradient,
                        color: C.textPrimary,
                        fontSize: "14px", fontWeight: 600,
                        cursor: loading === plan.id ? "wait" : "pointer",
                        opacity: loading === plan.id ? 0.7 : 1,
                        transition: "all 0.2s ease",
                        boxShadow: isPopular
                          ? "0 4px 20px rgba(124,58,237,0.4)"
                          : `0 4px 20px ${plan.accent}30`,
                        letterSpacing: "0.3px",
                      }}
                    >
                      {loading === plan.id ? "Redirigiendo..." : isUpgrade ? `Actualizar a ${plan.name}` : `Obtener ${plan.name}`}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div style={{
          marginTop: "48px", textAlign: "center",
          padding: "24px",
          borderTop: "1px solid rgba(255,255,255,0.05)",
        }}>
          <div style={{
            display: "flex", justifyContent: "center", gap: "32px",
            flexWrap: "wrap",
          }}>
            {[
              { icon: "🔒", text: "Cifrado SSL" },
              { icon: "💳", text: `Suscripción mensual gestionada por ${providerLabel}` },
              { icon: "↩️", text: "Gestiona tu suscripción cuando quieras" },
            ].map((item, i) => (
              <div key={i} style={{
                display: "flex", alignItems: "center", gap: "8px",
                fontSize: "13px", color: C.textMuted,
              }}>
                <span>{item.icon}</span>
                <span>{item.text}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
