export const LIFETIME_STATUS = "lifetime";
export const LIFETIME_GRANT_PLAN = "elite";

export type LifetimeProvider = "lemonsqueezy" | "creem" | "polar" | "manual" | "none";

export interface LifetimeConfig {
  enabled: boolean;
  provider: LifetimeProvider;
  productId: string;
  variantId: string;
  paymentUrl: string;
  contactEmail: string;
  manual: boolean;
  priceUsd: number;
  seatCap: number;
}

export interface LifetimeOrder {
  userId: string | null;
  email: string | null;
  orderId: string | null;
  productId: string | null;
  variantId: string;
}

export interface LifetimeSeats {
  cap: number;
  taken: number;
  remaining: number | null;
  soldOut: boolean;
}

export const LIFETIME_FEATURES = [
  "Todo Elite, sin pagos mensuales",
  "Análisis IA, coach y backtesting ilimitados",
  "Opciones, griegos, GEX y simulador multi-pata",
  "Trade Picks alcistas y bajistas con contratos líquidos",
  "Screener de gamma, put/call ratio y Market Pulse",
  "Portafolio, alertas y resumen matutino",
  "Acceso a futuras mejoras del plan Elite",
  "Precio de fundador bloqueado para siempre",
];

export const LIFETIME_FAQS = [
  {
    q: "¿Qué significa “de por vida”?",
    a: "Acceso al plan Elite mientras el producto siga operativo, sin renovaciones mensuales. No es una garantía de que la plataforma exista para siempre.",
  },
  {
    q: "¿Hay límites de uso?",
    a: "Sí. El acceso es personal y mantiene límites razonables de API y datos para evitar abuso. No es una licencia para revender ni para uso institucional.",
  },
  {
    q: "¿Puedo pedir reembolso?",
    a: "Aplica la política de reembolso publicada en /refund. Si el acceso ya se usó de forma intensiva, el reembolso puede no ser posible.",
  },
  {
    q: "¿Qué pasa si ya pago Pro o Elite?",
    a: "Puedes comprar Lifetime, pero la suscripción mensual anterior no se cancela automáticamente. Cancélala desde el portal de pagos para no pagar dos veces.",
  },
  {
    q: "¿El precio sube después?",
    a: "El precio de fundador está bloqueado para quien compre dentro del cupo. Si el cupo se agota o sube el precio, las compras anteriores no cambian.",
  },
];

export function parseUsdPrice(value: unknown, fallback = 399): number {
  if (value == null || String(value).trim() === "") return fallback;
  const parsed = typeof value === "number" ? value : Number(String(value).trim());
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback;
  return Math.round(parsed);
}

export function parseSeatCap(value: unknown, fallback = 100): number {
  if (value == null || String(value).trim() === "") return fallback;
  const parsed = typeof value === "number" ? value : Number(String(value).trim());
  if (!Number.isFinite(parsed) || parsed < 0) return fallback;
  return Math.floor(parsed);
}

export function resolveLifetimeProvider(
  env: Record<string, string | undefined> = process.env
): LifetimeProvider {
  const configured = (env.PAYMENT_PROVIDER || "").trim().toLowerCase();
  if (configured === "paypal" || configured === "manual") return "manual";
  if (configured === "creem") return "creem";
  if (configured === "polar") return "polar";
  if (configured === "lemonsqueezy" || configured === "ls") return "lemonsqueezy";
  if (configured === "whop") return "none";

  if ((env.LIFETIME_PAYMENT_URL || "").trim()) return "manual";
  if (env.CREEM_LIFETIME_PRODUCT_ID && !env.POLAR_LIFETIME_PRODUCT_ID) return "creem";
  if (env.POLAR_LIFETIME_PRODUCT_ID && !env.CREEM_LIFETIME_PRODUCT_ID) return "polar";
  if (
    env.CREEM_API_KEY &&
    !env.POLAR_ACCESS_TOKEN &&
    !env.LEMONSQUEEZY_API_KEY
  ) {
    return "creem";
  }
  if (
    env.POLAR_ACCESS_TOKEN &&
    !env.CREEM_API_KEY &&
    !env.LEMONSQUEEZY_API_KEY
  ) {
    return "polar";
  }
  return "lemonsqueezy";
}

export function getLifetimeConfig(
  env: Record<string, string | undefined> = process.env
): LifetimeConfig {
  const provider = resolveLifetimeProvider(env);
  const variantId = (env.LEMONSQUEEZY_LIFETIME_VARIANT_ID || "").trim();
  const paymentUrl = (env.LIFETIME_PAYMENT_URL || "").trim();
  const contactEmail = (env.LIFETIME_CONTACT_EMAIL || "sales@prospector.com").trim();
  const productId =
    provider === "creem"
      ? (env.CREEM_LIFETIME_PRODUCT_ID || "").trim()
      : provider === "polar"
        ? (env.POLAR_LIFETIME_PRODUCT_ID || "").trim()
        : provider === "manual"
          ? ""
          : variantId;

  return {
    enabled:
      provider === "manual"
        ? paymentUrl.length > 0
        : provider !== "none" && productId.length > 0,
    provider,
    productId,
    variantId,
    paymentUrl,
    contactEmail,
    manual: provider === "manual",
    priceUsd: parseUsdPrice(env.LIFETIME_PRICE_USD, 399),
    seatCap: parseSeatCap(env.LIFETIME_SEAT_CAP, 100),
  };
}

export function computeLifetimeSeats(cap: number, taken: number): LifetimeSeats {
  const safeCap = Math.max(0, Math.floor(Number.isFinite(cap) ? cap : 0));
  const safeTaken = Math.max(0, Math.floor(Number.isFinite(taken) ? taken : 0));
  const remaining = safeCap > 0 ? Math.max(0, safeCap - safeTaken) : null;
  return {
    cap: safeCap,
    taken: safeTaken,
    remaining,
    soldOut: safeCap > 0 && safeTaken >= safeCap,
  };
}

export function parseLsLifetimeOrder(
  event: any,
  variantId: string
): LifetimeOrder | null {
  const attrs = event?.data?.attributes ?? event?.attributes;
  if (!attrs || !variantId) return null;

  const item = attrs.first_order_item ?? {};
  const actualVariant = attrs.variant_id ?? item.variant_id;
  if (actualVariant == null || String(actualVariant) !== String(variantId)) return null;

  const custom =
    attrs.custom_data && typeof attrs.custom_data === "object"
      ? attrs.custom_data
      : {};

  const userId =
    typeof custom.userId === "string"
      ? custom.userId
      : typeof custom.user_id === "string"
        ? custom.user_id
        : typeof custom.app_user_id === "string"
          ? custom.app_user_id
          : null;

  const emailRaw =
    attrs.user_email ??
    attrs.customer_email ??
    custom.email ??
    custom.user_email ??
    null;
  const email =
    typeof emailRaw === "string" && emailRaw.trim()
      ? emailRaw.trim().toLowerCase()
      : null;

  const orderIdRaw =
    event?.data?.id ??
    attrs.order_id ??
    attrs.identifier ??
    null;
  const productIdRaw = attrs.product_id ?? item.product_id ?? null;

  return {
    userId,
    email,
    orderId:
      orderIdRaw != null && String(orderIdRaw).trim()
        ? String(orderIdRaw).trim()
        : null,
    productId:
      productIdRaw != null && String(productIdRaw).trim()
        ? String(productIdRaw).trim()
        : null,
    variantId: String(actualVariant),
  };
}
