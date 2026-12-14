/**
 * Universo de "Cerca de EMAs".
 *
 * Lista CURADA de grandes líquidas de EE. UU. (S&P 500 + Nasdaq). No es la
 * composición oficial de los índices (esa cambia cada trimestre): es una
 * selección estable de nombres con cadena líquida y volumen alto, ordenada de
 * más a menos líquida. La API escanea los primeros `limit` símbolos.
 *
 * Si un ticker desaparece (adquisición, cambio de símbolo), el escaneo lo
 * descarta sin romper la respuesta; para actualizar la lista basta editar estas
 * constantes.
 */

export const NEAR_EMA_SYMBOL_RE = /^[A-Z][A-Z0-9.\-]{0,9}$/;

/** S&P 500 — grandes líquidas (orden aproximado por liquidez). */
export const SP500_LIQUID: string[] = [
  'AAPL', 'MSFT', 'NVDA', 'AMZN', 'GOOGL', 'GOOG', 'META', 'TSLA', 'AVGO', 'BRK-B',
  'JPM', 'LLY', 'V', 'UNH', 'XOM', 'MA', 'COST', 'HD', 'PG', 'JNJ',
  'ABBV', 'WMT', 'NFLX', 'CRM', 'BAC', 'ORCL', 'CVX', 'MRK', 'KO', 'PEP',
  'AMD', 'TMO', 'ADBE', 'CSCO', 'ACN', 'MCD', 'LIN', 'ABT', 'PM', 'IBM',
  'GE', 'CAT', 'GS', 'ISRG', 'INTU', 'NOW', 'QCOM', 'TXN', 'AMGN', 'UBER',
  'RTX', 'SPGI', 'BKNG', 'HON', 'PGR', 'UNP', 'T', 'COP', 'BLK', 'ELV',
  'SYK', 'PLD', 'AMAT', 'MU', 'LRCX', 'KLAC', 'PANW', 'ADI', 'GILD', 'VRTX',
  'MDT', 'C', 'SCHW', 'CB', 'MRSH', 'ADP', 'BMY', 'CI', 'SO', 'DUK',
  'NEE', 'EOG', 'SLB', 'ITW', 'WM', 'NOC', 'APD', 'SHW', 'ECL', 'ICE',
  'GM', 'F', 'PSX', 'MPC', 'VLO', 'OXY', 'HAL', 'BKR', 'FCX', 'NEM',
];

/** Nasdaq — grandes líquidas (incluye algunos ADR cotizados en Nasdaq). */
export const NASDAQ_LIQUID: string[] = [
  'AAPL', 'MSFT', 'NVDA', 'AMZN', 'AVGO', 'META', 'TSLA', 'GOOGL', 'GOOG', 'COST',
  'NFLX', 'AMD', 'ADBE', 'CSCO', 'ACN', 'INTU', 'QCOM', 'TXN', 'AMGN', 'ISRG',
  'BKNG', 'AMAT', 'MU', 'LRCX', 'KLAC', 'PANW', 'ADI', 'GILD', 'VRTX', 'MDLZ',
  'ADP', 'PEP', 'TMUS', 'CHTR', 'CMCSA', 'PDD', 'MELI', 'CEG', 'GEV', 'APP',
  'AXON', 'DDOG', 'CRWD', 'SNOW', 'MDB', 'ZS', 'TEAM', 'WDAY', 'FTNT', 'CPRT',
  'ROP', 'KDP', 'MNST', 'KHC', 'CSX', 'PAYX', 'BIIB', 'IDXX', 'EXC', 'XEL',
  'AEP', 'TTD', 'TTWO', 'DLTR', 'MSTR', 'SMCI', 'ARM', 'ABNB', 'PYPL', 'COIN',
  'PLTR', 'HOOD', 'MRNA', 'ON', 'MCHP', 'NXPI', 'SWKS', 'QRVO', 'MTCH', 'JD',
  'BIDU', 'NTES', 'TCOM', 'GFS', 'ILMN',
];

function normalize(list: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of list) {
    const s = String(raw || '').trim().toUpperCase();
    if (!NEAR_EMA_SYMBOL_RE.test(s) || seen.has(s)) continue;
    seen.add(s);
    out.push(s);
  }
  return out;
}

/** Intercala dos listas para que el primer `limit` cubra ambos índices. */
function interleave(a: string[], b: string[]): string[] {
  const out: string[] = [];
  const max = Math.max(a.length, b.length);
  for (let i = 0; i < max; i++) {
    if (i < a.length) out.push(a[i]);
    if (i < b.length) out.push(b[i]);
  }
  return out;
}

/** Unión normalizada y sin duplicados, intercalada S&P 500 / Nasdaq. */
export const NEAR_EMA_UNIVERSE: string[] = normalize(interleave(SP500_LIQUID, NASDAQ_LIQUID));

/**
 * Símbolos a escanear. Sin `limit` devuelve el universo completo; con `limit`
 * recorta los primeros N (los más líquidos).
 */
export function nearEmaUniverse(limit?: number): string[] {
  if (limit == null || !Number.isFinite(limit) || limit <= 0) return [...NEAR_EMA_UNIVERSE];
  return NEAR_EMA_UNIVERSE.slice(0, Math.floor(limit));
}

/** Normaliza una lista personalizada (`?symbols=`) con el mismo criterio. */
export function normalizeNearEmaSymbols(list: string[]): string[] {
  return normalize(list);
}
