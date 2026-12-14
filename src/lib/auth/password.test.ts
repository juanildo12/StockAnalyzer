import { describe, it, expect } from 'vitest';
import { hashPassword, verifyPassword, isStrongEnoughPassword } from './password';

describe('password hashing (scrypt)', () => {
  it('produce un hash con formato scrypt$salt$hash', () => {
    const hash = hashPassword('correct horse battery staple');
    const parts = hash.split('$');
    expect(parts).toHaveLength(3);
    expect(parts[0]).toBe('scrypt');
    expect(parts[1]).toMatch(/^[a-f0-9]{32}$/);
    expect(parts[2]).toMatch(/^[a-f0-9]{128}$/);
  });

  it('verifica la contraseña correcta y rechaza la incorrecta', () => {
    const hash = hashPassword('my-secret-pass');
    expect(verifyPassword('my-secret-pass', hash)).toBe(true);
    expect(verifyPassword('my-secret-pas', hash)).toBe(false);
    expect(verifyPassword('', hash)).toBe(false);
  });

  it('usa salts distintos para la misma contraseña', () => {
    const a = hashPassword('same-password');
    const b = hashPassword('same-password');
    expect(a).not.toBe(b);
    expect(verifyPassword('same-password', a)).toBe(true);
    expect(verifyPassword('same-password', b)).toBe(true);
  });

  it('devuelve false ante hashes inválidos o ausentes', () => {
    expect(verifyPassword('x', null)).toBe(false);
    expect(verifyPassword('x', undefined)).toBe(false);
    expect(verifyPassword('x', '')).toBe(false);
    expect(verifyPassword('x', 'plaintext')).toBe(false);
    expect(verifyPassword('x', 'scrypt$nothex$nothex')).toBe(false);
  });
});

describe('isStrongEnoughPassword', () => {
  it('exige al menos 8 caracteres', () => {
    expect(isStrongEnoughPassword('1234567')).toBe(false);
    expect(isStrongEnoughPassword('12345678')).toBe(true);
    expect(isStrongEnoughPassword('a much longer passphrase')).toBe(true);
  });

  it('rechaza vacío o solo espacios', () => {
    expect(isStrongEnoughPassword('')).toBe(false);
    expect(isStrongEnoughPassword('        ')).toBe(false);
  });
});
