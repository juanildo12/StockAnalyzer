/**
 * Calculadora de position sizing para SPY (0DTE/3DTE) — educativo.
 * Fórmula: riskDollars = accountSize * (riskPct / 100)
 *          riskPerContract = premium * 100 * (stopPct / 100)
 *          contracts = floor(riskDollars / riskPerContract)
 */

export interface SizingInput {
  accountSize: number;
  riskPct: number; // ej. 1 => 1%
  premium: number; // precio del contrato (por acción), ej. 2.50
  stopPct: number; // ej. 20 => 20%
}

export interface SizingResult {
  contracts: number;
  riskDollars: number;
  riskPerContract: number;
  /** true si no alcanza para 1 contrato */
  insufficient: boolean;
  /** Explicación breve en español */
  note: string;
}

export function computeSpySizing(input: SizingInput): SizingResult {
  const { accountSize, riskPct, premium, stopPct } = input;

  if (!Number.isFinite(accountSize) || accountSize <= 0) {
    return {
      contracts: 0,
      riskDollars: 0,
      riskPerContract: 0,
      insufficient: true,
      note: 'Ingresa un tamaño de cuenta válido.',
    };
  }
  if (!Number.isFinite(riskPct) || riskPct <= 0) {
    return {
      contracts: 0,
      riskDollars: 0,
      riskPerContract: 0,
      insufficient: true,
      note: 'El % de riesgo debe ser mayor a 0.',
    };
  }
  if (!Number.isFinite(premium) || premium <= 0) {
    return {
      contracts: 0,
      riskDollars: 0,
      riskPerContract: 0,
      insufficient: true,
      note: 'Ingresa un premium válido (> 0).',
    };
  }
  if (!Number.isFinite(stopPct) || stopPct <= 0) {
    return {
      contracts: 0,
      riskDollars: 0,
      riskPerContract: 0,
      insufficient: true,
      note: 'El % de stop debe ser mayor a 0.',
    };
  }

  const riskDollars = accountSize * (riskPct / 100);
  const riskPerContract = premium * 100 * (stopPct / 100);

  if (riskPerContract <= 0) {
    return {
      contracts: 0,
      riskDollars,
      riskPerContract: 0,
      insufficient: true,
      note: 'Cálculo inválido: riesgo por contrato = 0.',
    };
  }

  const raw = Math.floor(riskDollars / riskPerContract);
  const contracts = Math.max(0, raw);
  const insufficient = contracts < 1;

  return {
    contracts,
    riskDollars,
    riskPerContract,
    insufficient,
    note: insufficient
      ? '0 contratos (riesgo insuficiente) con estos parámetros.'
      : `Máximo ${contracts} contrato${contracts === 1 ? '' : 's'} según el riesgo definido.`,
  };
}
