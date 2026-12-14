'use client';

import { useEffect, useMemo, useState } from 'react';
import { colors as C, radius as R, font as F, spacing as S } from '@/src/utils/webTheme';
import SpyTimingClock from './SpyTimingClock';
import SpySizingCalculator from './SpySizingCalculator';
import SpyDecayTable from './SpyDecayTable';
import SpyDecisionChecklist from './SpyDecisionChecklist';
import SpyDailyWorksheet from './SpyDailyWorksheet';
import SectionHelp from './SectionHelp';
import { computeSpyTimingState, type SpyTimingWindow } from '@/src/lib/spyTiming/time';
import { computeSpySizing, type SizingResult } from '@/src/lib/spyTiming/sizing';

const DEFAULT_SIZING = computeSpySizing({
  accountSize: 10000,
  riskPct: 1,
  premium: 2.5,
  stopPct: 20,
});

/**
 * Vista principal: SPY 0/3 Timing System (educativo).
 * La ventana se recalcula en vivo y el sizing se comparte con el checklist.
 */
export default function SpyTimingSystemView() {
  const [currentWindow, setCurrentWindow] = useState<SpyTimingWindow>(
    () => computeSpyTimingState().window
  );
  const [sizingResult, setSizingResult] = useState<SizingResult>(DEFAULT_SIZING);

  useEffect(() => {
    const tick = () => setCurrentWindow(computeSpyTimingState().window);
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  const sizingSummary = useMemo(
    () => `${sizingResult.contracts} contrato(s) · ${sizingResult.note}`,
    [sizingResult]
  );

  return (
    <div
      style={{
        width: '100%',
        maxWidth: 1100,
        margin: '0 auto',
        padding: `${S.lg} ${S.md}`,
        boxSizing: 'border-box',
        display: 'flex',
        flexDirection: 'column',
        gap: S.xl,
      }}
    >
      {/* Encabezado */}
      <div>
        <div
          style={{
            fontSize: F.sizeXs,
            letterSpacing: '0.12em',
            color: C.accentLight,
            textTransform: 'uppercase',
            marginBottom: S.xs,
            fontFamily: F.mono,
          }}
        >
          SPY 0/3 Timing System
        </div>
        <h1
          style={{
            margin: 0,
            fontSize: 'clamp(1.5rem, 3vw, 2.25rem)',
            fontWeight: 800,
            color: C.textPrimary,
            letterSpacing: '-0.02em',
          }}
        >
          Sistema de timing para opciones SPY
        </h1>
        <p
          style={{
            marginTop: S.sm,
            color: C.textSecondary,
            fontSize: F.sizeBase,
            lineHeight: 1.6,
            maxWidth: 720,
          }}
        >
          Herramienta educativa inspirada en un framework disciplinado: ventanas horarias, sizing, coste del
          tiempo, checklist previo y worksheet diario. No sustituye tu plan ni constituye consejo de
          inversión.
        </p>
      </div>

      {/* Disclaimer */}
      <div
        style={{
          padding: `${S.md} ${S.lg}`,
          borderRadius: R.lg,
          border: `1px solid ${C.warningBorder}`,
          background: C.warningBg,
          color: C.textSecondary,
          fontSize: F.sizeSm,
          lineHeight: 1.5,
        }}
      >
        <strong style={{ color: C.warning }}>Aviso:</strong> Herramienta educativa. No constituye consejo de
        inversión. Opera bajo tu propia responsabilidad y reglas de gestión de riesgo.
      </div>

      <section>
        <SectionHelp
          title="Cómo leer el reloj de ventanas"
          sub="La hora manda: solo se opera dentro de las franjas elegibles"
        >
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>
              <strong style={{ color: C.positive }}>0DTE Eligible (9:30–11:30 ET):</strong> ventana de la
              mañana. Hay liquidez, pero el contrato pierde valor muy rápido. Disciplina y salida rápida.
            </li>
            <li>
              <strong style={{ color: C.negative }}>Blackout (11:30–13:00 ET):</strong> no se opera. Es la
              zona de almuerzo, con movimientos erráticos y spreads más anchos.
            </li>
            <li>
              <strong style={{ color: C.info }}>3DTE Eligible (13:00–16:00 ET):</strong> segunda ventana del
              día. El contrato tiene más tiempo para respirar y el decay es más lento que en 0DTE.
            </li>
            <li>
              <strong>Mercado cerrado:</strong> fuera de 9:30–16:00 ET o en fin de semana no hay ventanas
              activas. El contador muestra cuánto falta para el próximo cambio.
            </li>
          </ul>
          <div style={{ marginTop: S.sm }}>
            La ventana es una condición necesaria, no una señal de entrada. El setup y el checklist siguen
            mandando.
          </div>
        </SectionHelp>
        <SpyTimingClock />
      </section>

      <section>
        <SectionHelp
          title="Cómo calcular tu sizing"
          sub="Primero define cuánto puedes perder, luego cuántos contratos caben"
        >
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>
              <strong>Riesgo en dólares</strong> = tamaño de cuenta × (% de riesgo ÷ 100). Ej.: $10,000 × 1%
              = $100.
            </li>
            <li>
              <strong>Riesgo por contrato</strong> = premium × 100 × (% de stop ÷ 100). Ej.: $2.50 × 100 ×
              20% = $50.
            </li>
            <li>
              <strong>Contratos</strong> = redondear hacia abajo (riesgo en dólares ÷ riesgo por contrato).
              Ej.: $100 ÷ $50 = 2 contratos.
            </li>
            <li>
              Si el resultado es menor que 1, la herramienta muestra <strong>0 contratos (riesgo
              insuficiente)</strong>: no fuerces el tamaño.
            </li>
          </ul>
          <div style={{ marginTop: S.sm }}>
            Usa un % de riesgo que puedas asumir en una racha de pérdidas. El sizing correcto protege la
            cuenta; el tamaño emocional la destruye.
          </div>
        </SectionHelp>
        <SpySizingCalculator onResultChange={setSizingResult} />
      </section>

      <section>
        <SectionHelp
          title="Cómo interpretar la tabla de decay"
          sub="El tiempo es el coste real de una opción"
        >
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>
              <strong>0DTE</strong> concentra todo su valor en pocas horas: el theta (decay) es extremo y se
              acelera según pasa el día.
            </li>
            <li>
              <strong>3DTE</strong> reparte el decay en más sesiones: al inicio pierde menos valor por hora,
              pero sigue existiendo.
            </li>
            <li>
              La tabla compara escenarios ilustrativos (premium, movimiento esperado y decay). No son
              cotizaciones reales ni una promesa de retorno.
            </li>
          </ul>
          <div style={{ marginTop: S.sm }}>
            Regla práctica: cuanto menos tiempo queda, más rápido tienes que tener razón y más rápido debes
            cortar si el trade no funciona.
          </div>
        </SectionHelp>
        <SpyDecayTable />
      </section>

      <section>
        <SectionHelp
          title="Cómo usar el checklist"
          sub="Ocho pasos: si uno falla, no hay trade"
        >
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>Revisa la ventana horaria, el contexto del mercado y si hay eventos de riesgo.</li>
            <li>Confirma estructura, nivel de entrada, invalidación y stop antes de mirar el contrato.</li>
            <li>El paso 8 toma el número de contratos de la calculadora de sizing de arriba.</li>
            <li>
              Si algún paso queda en rojo o sin confirmar, el resultado es <strong>No Trade</strong> con el
              motivo. No se negocia con el checklist a medias.
            </li>
          </ul>
          <div style={{ marginTop: S.sm }}>
            El checklist no predice el mercado: evita operar por impulso y deja por escrito por qué entras.
          </div>
        </SectionHelp>
        <SpyDecisionChecklist
          currentWindow={currentWindow}
          sizingContracts={sizingResult.contracts}
          sizingInsufficient={sizingResult.insufficient}
        />
        <p
          style={{
            marginTop: S.sm,
            fontSize: F.sizeXs,
            color: C.textMuted,
            lineHeight: 1.5,
          }}
        >
          El Paso 8 del checklist usa el resultado de la calculadora de sizing de arriba: {sizingSummary}.
        </p>
      </section>

      <section>
        <SectionHelp
          title="Cómo llenar el Daily Worksheet"
          sub="Tu plan escrito antes de que abra el mercado"
        >
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            <li>Anota niveles clave, invalidación, targets y el máximo de trades antes de operar.</li>
            <li>
              Define tu <strong>daily loss cap</strong> y tu <strong>green day stop</strong> (cuánto estás
              dispuesto a devolver después de un buen inicio).
            </li>
            <li>Fija el spread máximo aceptable: si el mercado lo supera, no hay entrada.</li>
            <li>
              El worksheet se guarda en este navegador (localStorage). No se sube a la nube ni se comparte.
            </li>
          </ul>
          <div style={{ marginTop: S.sm }}>
            Al cerrar la sesión, compara lo planeado con lo ejecutado. Ahí está la mejora real del sistema.
          </div>
        </SectionHelp>
        <SpyDailyWorksheet />
      </section>
    </div>
  );
}
