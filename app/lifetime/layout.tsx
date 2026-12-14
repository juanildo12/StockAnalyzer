import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Founder Lifetime · Prospector",
  description:
    "Acceso completo al plan Elite de Prospector con un solo pago. Cupo de fundador limitado, sin renovación mensual.",
  openGraph: {
    title: "Founder Lifetime · Prospector",
    description:
      "Paga una vez y mantén el acceso Elite. Herramientas de análisis, opciones, trade picks y backtesting.",
    type: "website",
  },
};

export default function LifetimeLayout({ children }: { children: React.ReactNode }) {
  return children;
}
