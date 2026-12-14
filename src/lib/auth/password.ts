import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';

// scrypt parameters — 16 MB of memory per hash, safe default for server use.
const N = 16384;
const R = 8;
const P = 1;
const KEY_LEN = 64;

/** Hashea una contraseña con scrypt. Devuelve `scrypt$<saltHex>$<hashHex>`. */
export function hashPassword(password: string): string {
  if (typeof password !== 'string' || password.length < 8) {
    throw new Error('La contraseña debe tener al menos 8 caracteres.');
  }
  const salt = randomBytes(16);
  const derived = scryptSync(password, salt, KEY_LEN, { N, r: R, p: P });
  return `scrypt$${salt.toString('hex')}$${derived.toString('hex')}`;
}

/** Verifica una contraseña contra un hash generado por `hashPassword`. */
export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  if (typeof password !== 'string' || !stored) return false;
  const parts = stored.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  try {
    const salt = Buffer.from(parts[1], 'hex');
    const expected = Buffer.from(parts[2], 'hex');
    if (salt.length === 0 || expected.length === 0) return false;
    const derived = scryptSync(password, salt, expected.length, { N, r: R, p: P });
    return derived.length === expected.length && timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function isStrongEnoughPassword(password: string): boolean {
  return typeof password === 'string' && password.trim().length >= 8 && password.length <= 200;
}
