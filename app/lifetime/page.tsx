"use client";

import { useEffect, useRef, useState } from "react";
import { signIn, useSession } from "next-auth/react";
import { colors as C } from "@/src/utils/webTheme";
import {
  LIFETIME_FAQS,
  LIFETIME_FEATURES,
  type LifetimeSeats,
} from "@/src/lib/payments/lifetime";

interface LifetimeOffer {
  enabled: boolean;
  provider: string;
  manual?: boolean;
  contactEmail?: string;
  priceUsd: number;
  seatCap: number;
  seats: LifetimeSeats & { source: string };
}

interface SubscriptionInfo {
  plan: string;
  status: string;
  isLifetime?: boolean;
}

function money(value: number) {
  return `$${Math.round(value).toLocaleString("en-US")}`;
}

function seatsLabel(offer: LifetimeOffer | null) {
  if (!offer) return "Cupo por confirmar";
  if (offer.seatCap <= 0) return "Cupo abierto";
  if (offer.seats.soldOut) return "Cupo agotado";
  return `${offer.seats.remaining} de ${offer.seatCap} plazas disponibles`;
}

export default function LifetimePage() {
  const { data: session, status, update } = useSession();
  const [offer, setOffer] = useState<LifetimeOffer | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [messageTone, setMessageTone] = useState<"info" | "error" | "success">("info");
  const checkoutStarted = useRef(false);

  const isAuthenticated = status === "authenticated";
  const hasLifetime = subscription?.isLifetime === true || subscription?.status === "lifetime";
  const currentPlan = subscription?.plan || "free";
  const hasElite = currentPlan === "elite" || currentPlan === "enterprise";

  useEffect(() => {
    let cancelled = false;
    fetch("/api/v1/payments/lifetime")
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled) setOffer(data);
      })
      .catch(() => {
        if (!cancelled) setMessage("No se pudo cargar la oferta.");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    fetch("/api/v1/payments/subscription")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data) setSubscription(data);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("success") !== "true" || !isAuthenticated) return;

    setMessageTone("success");
    setMessage("Pago recibido. Estamos activando tu acceso Lifetime…");
    void update();

    let tries = 0;
    const poll = async () => {
      try {
        const res = await fetch("/api/v1/payments/subscription");
        const data = await res.json().catch(() => null);
        if (data && (data.isLifetime || data.status === "lifetime")) {
          setSubscription(data);
          setMessage("Listo. Tu acceso Lifetime está activo.");
          return;
        }
      } catch {}
      tries += 1;
      if (tries < 6) setTimeout(poll, 2000);
      else setMessage("El pago se registró. Si el acceso no aparece, recarga en unos minutos.");
    };
    void poll();
  }, [isAuthenticated, update]);

  async function startCheckout() {
    setLoading(true);
    setMessage(null);
    try {
      const res = await fetch("/api/v1/payments/lifetime/checkout", { method: "POST" });
      const data = await res.json().catch(() => ({}));

      if (res.status === 401) {
        await signIn("google", { callbackUrl: "/lifetime?checkout=1" });
        return;
      }

      if (data.url) {
        window.location.href = data.url;
        return;
      }

      setMessageTone(res.ok ? "info" : "error");
      setMessage(data?.error || "No se pudo iniciar el checkout.");
    } catch {
      setMessageTone("error");
      setMessage("No se pudo iniciar el checkout. Inténtalo de nuevo.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (status !== "authenticated" || checkoutStarted.current) return;
    if (!new URLSearchParams(window.location.search).has("checkout")) return;
    checkoutStarted.current = true;
    window.history.replaceState({}, "", "/lifetime");
    void startCheckout();
  }, [status]);

  function handleBuy() {
    if (!isAuthenticated) {
      void signIn("google", { callbackUrl: "/lifetime?checkout=1" });
      return;
    }
    void startCheckout();
  }

  const disabled =
    !offer?.enabled || offer?.seats.soldOut || hasLifetime || hasElite || loading;
  const contactEmail = offer?.contactEmail || "sales@prospector.com";
  const receiptHref = `mailto:${contactEmail}?subject=${encodeURIComponent(
    "Comprobante Founder Lifetime"
  )}&body=${encodeURIComponent(
    `Hola, pagué el Founder Lifetime.\n\nCuenta: ${session?.user?.email || ""}\nAdjunto el comprobante de PayPal.`
  )}`;

  return (
    <main
      style={{
        minHeight: "100vh",
        background: C.bg,
        color: C.textSecondary,
        fontFamily: "'Inter', system-ui, -apple-system, sans-serif",
        padding: "0 20px 64px",
        position: "relative",
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: "-260px",
          left: "50%",
          transform: "translateX(-50%)",
          width: "900px",
          height: "700px",
          background: "radial-gradient(ellipse, rgba(45,212,191,0.14) 0%, transparent 68%)",
          pointerEvents: "none",
        }}
      />

      <div style={{ maxWidth: 1120, margin: "0 auto", position: "relative", zIndex: 1 }}>
        <nav
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "24px 0",
            gap: 16,
          }}
        >
          <a
            href="/"
            style={{ color: C.textPrimary, fontWeight: 800, letterSpacing: "-0.4px", textDecoration: "none" }}
          >
            Prospector
          </a>
          <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
            <a
              href="/settings/billing"
              style={{ color: C.textMuted, fontSize: 13, textDecoration: "none" }}
            >
              Planes mensuales
            </a>
            {isAuthenticated ? (
              <span style={{ color: C.accentLight, fontSize: 12, fontWeight: 700 }}>
                {session?.user?.email}
              </span>
            ) : (
              <button
                onClick={() => signIn("google", { callbackUrl: "/lifetime" })}
                style={{
                  padding: "9px 16px",
                  borderRadius: 9,
                  border: `1px solid ${C.accentBorder}`,
                  background: C.accentGlow,
                  color: C.accentLight,
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Entrar
              </button>
            )}
          </div>
        </nav>

        <section
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(0, 1.1fr) minmax(300px, 0.9fr)",
            gap: 40,
            alignItems: "center",
            padding: "44px 0 32px",
          }}
        >
          <div>
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 8,
                padding: "6px 13px",
                borderRadius: 99,
                border: `1px solid ${C.accentBorder}`,
                background: C.accentGlow,
                color: C.accentLight,
                fontSize: 11,
                fontWeight: 800,
                letterSpacing: "1px",
                textTransform: "uppercase",
                marginBottom: 22,
              }}
            >
              <span style={{ width: 6, height: 6, borderRadius: "50%", background: C.accent }} />
              Founder Lifetime
            </div>

            <h1
              style={{
                margin: 0,
                maxWidth: 700,
                color: C.textPrimary,
                fontSize: "clamp(38px, 6vw, 64px)",
                lineHeight: 0.98,
                letterSpacing: "-2.4px",
                fontWeight: 900,
              }}
            >
              Paga una vez.
              <br />
              <span style={{ color: C.accentLight }}>Opera con ventaja.</span>
            </h1>

            <p
              style={{
                margin: "22px 0 0",
                maxWidth: 620,
                color: C.textSecondary,
                fontSize: 18,
                lineHeight: 1.65,
              }}
            >
              Acceso completo al plan Elite de Prospector, sin renovación mensual. Si entras
              en el cupo de fundador, el precio queda bloqueado para siempre.
            </p>

            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 24 }}>
              {[
                "Pago único",
                "Acceso Elite",
                "Cupo real",
                "Sin renovación",
              ].map((item) => (
                <span
                  key={item}
                  style={{
                    padding: "7px 11px",
                    borderRadius: 8,
                    border: `1px solid ${C.border}`,
                    background: C.bgCard,
                    color: C.textMuted,
                    fontSize: 12,
                    fontWeight: 700,
                  }}
                >
                  {item}
                </span>
              ))}
            </div>
          </div>

          <div
            style={{
              borderRadius: 18,
              padding: 1,
              background: `linear-gradient(145deg, ${C.accentBorder}, ${C.border} 45%, ${C.infoBorder})`,
              boxShadow: "0 24px 70px rgba(0,0,0,0.42)",
            }}
          >
            <div
              style={{
                borderRadius: 17,
                background: C.bgCard,
                padding: 26,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
                <div>
                  <div style={{ color: C.textMuted, fontSize: 11, fontWeight: 800, letterSpacing: "1px" }}>
                    FOUNDER LIFETIME
                  </div>
                  <div style={{ color: C.textPrimary, fontSize: 18, fontWeight: 800, marginTop: 4 }}>
                    Elite para siempre
                  </div>
                </div>
                <span
                  style={{
                    alignSelf: "flex-start",
                    padding: "5px 9px",
                    borderRadius: 7,
                    background: C.positiveBg,
                    border: `1px solid ${C.positiveBorder}`,
                    color: C.positive,
                    fontSize: 10,
                    fontWeight: 800,
                  }}
                >
                  PAGO ÚNICO
                </span>
              </div>

              <div style={{ margin: "24px 0 20px" }}>
                <span style={{ color: C.textPrimary, fontSize: 52, fontWeight: 900, letterSpacing: "-2px" }}>
                  {offer ? money(offer.priceUsd) : "—"}
                </span>
                <span style={{ color: C.textMuted, fontSize: 14, marginLeft: 8 }}>una sola vez</span>
                <div style={{ color: C.textMuted, fontSize: 12, marginTop: 6 }}>
                  Sin cargos recurrentes. Sin renovación automática.
                </div>
              </div>

              <div
                style={{
                  padding: "12px 14px",
                  borderRadius: 10,
                  background: C.accentGlow,
                  border: `1px solid ${C.accentBorder}`,
                  color: C.accentLight,
                  fontSize: 12,
                  fontWeight: 700,
                  lineHeight: 1.5,
                  marginBottom: 18,
                }}
              >
                {seatsLabel(offer)}
              </div>

              <button
                onClick={handleBuy}
                disabled={disabled}
                style={{
                  width: "100%",
                  padding: "14px 18px",
                  borderRadius: 10,
                  border: "none",
                  background: disabled
                    ? C.bgElevated
                    : `linear-gradient(135deg, ${C.accent}, ${C.accentLight})`,
                  color: disabled ? C.textMuted : C.bg,
                  fontSize: 14,
                  fontWeight: 900,
                  cursor: disabled ? "not-allowed" : "pointer",
                  boxShadow: disabled ? "none" : "0 10px 30px rgba(45,212,191,0.25)",
                }}
              >
                {hasLifetime
                  ? "Ya eres Lifetime"
                  : hasElite
                    ? "Ya tienes Elite activo"
                    : !offer?.enabled
                      ? "Apertura próximamente"
                      : offer?.seats.soldOut
                        ? "Cupo agotado"
                        : loading
                          ? "Abriendo checkout…"
                          : offer?.manual
                            ? isAuthenticated
                              ? "Pagar con PayPal"
                              : "Entrar y pagar con PayPal"
                            : isAuthenticated
                              ? "Comprar Founder Lifetime"
                              : "Entrar y comprar"}
              </button>

              <div style={{ color: C.textMuted, fontSize: 11, lineHeight: 1.5, marginTop: 12, textAlign: "center" }}>
                {offer?.manual ? (
                  <>
                    Pago seguro vía PayPal. Tras pagar, envía el comprobante a{" "}
                    <a href={receiptHref} style={{ color: C.accentLight, fontWeight: 700 }}>
                      {contactEmail}
                    </a>{" "}
                    indicando tu cuenta. La activación es manual.
                  </>
                ) : (
                  <>Pago seguro gestionado por el proveedor. El acceso se activa automáticamente.</>
                )}
              </div>

              {offer?.manual && (
                <a
                  href={receiptHref}
                  style={{
                    display: "block",
                    marginTop: 10,
                    textAlign: "center",
                    color: C.textMuted,
                    fontSize: 11,
                    textDecoration: "underline",
                  }}
                >
                  Ya pagué · enviar comprobante
                </a>
              )}

              {currentPlan === "pro" && !hasLifetime && (
                <div
                  style={{
                    marginTop: 14,
                    padding: "10px 12px",
                    borderRadius: 9,
                    background: C.warningBg,
                    border: `1px solid ${C.warningBorder}`,
                    color: C.warning,
                    fontSize: 11,
                    lineHeight: 1.5,
                  }}
                >
                  Tienes Pro activo. Después de comprar Lifetime, cancela Pro desde el portal
                  para no pagar dos veces.
                </div>
              )}
            </div>
          </div>
        </section>

        {message && (
          <div
            style={{
              margin: "8px 0 28px",
              padding: "13px 16px",
              borderRadius: 10,
              background:
                messageTone === "success"
                  ? C.positiveBg
                  : messageTone === "error"
                    ? C.negativeBg
                    : C.infoBg,
              border: `1px solid ${
                messageTone === "success"
                  ? C.positiveBorder
                  : messageTone === "error"
                    ? C.negativeBorder
                    : C.infoBorder
              }`,
              color:
                messageTone === "success"
                  ? C.positive
                  : messageTone === "error"
                    ? C.negative
                    : C.info,
              fontSize: 13,
              fontWeight: 600,
            }}
          >
            {message}
          </div>
        )}

        <section style={{ padding: "28px 0 8px" }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
            {LIFETIME_FEATURES.map((feature) => (
              <div
                key={feature}
                style={{
                  display: "flex",
                  gap: 10,
                  alignItems: "flex-start",
                  padding: "14px 16px",
                  borderRadius: 11,
                  background: C.bgCard,
                  border: `1px solid ${C.border}`,
                  color: C.textSecondary,
                  fontSize: 13,
                  lineHeight: 1.5,
                }}
              >
                <span style={{ color: C.accent, fontWeight: 900 }}>✓</span>
                <span>{feature}</span>
              </div>
            ))}
          </div>
        </section>

        <section style={{ padding: "44px 0 8px" }}>
          <h2 style={{ color: C.textPrimary, fontSize: 24, fontWeight: 900, margin: "0 0 14px" }}>
            Preguntas frecuentes
          </h2>
          <div style={{ display: "grid", gap: 10 }}>
            {LIFETIME_FAQS.map((faq) => (
              <details
                key={faq.q}
                style={{
                  background: C.bgCard,
                  border: `1px solid ${C.border}`,
                  borderRadius: 11,
                  padding: "14px 16px",
                }}
              >
                <summary
                  style={{
                    cursor: "pointer",
                    color: C.textPrimary,
                    fontSize: 14,
                    fontWeight: 700,
                  }}
                >
                  {faq.q}
                </summary>
                <p style={{ margin: "10px 0 0", color: C.textMuted, fontSize: 13, lineHeight: 1.6 }}>
                  {faq.a}
                </p>
              </details>
            ))}
          </div>
        </section>

        <footer
          style={{
            marginTop: 44,
            paddingTop: 20,
            borderTop: `1px solid ${C.border}`,
            color: C.textMuted,
            fontSize: 11,
            lineHeight: 1.6,
            display: "flex",
            justifyContent: "space-between",
            gap: 18,
            flexWrap: "wrap",
          }}
        >
          <span>Prospector · Founder Lifetime · No es asesoramiento financiero.</span>
          <span>
            <a href="/terms" style={{ color: C.textMuted }}>Términos</a>
            {" · "}
            <a href="/privacy" style={{ color: C.textMuted }}>Privacidad</a>
            {" · "}
            <a href="/refund" style={{ color: C.textMuted }}>Reembolsos</a>
          </span>
        </footer>
      </div>
    </main>
  );
}
