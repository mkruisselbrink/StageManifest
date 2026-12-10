// Copyright (C) 2026 StageManifest Contributors
// SPDX-License-Identifier: MIT

/**
 * Password hashing (`node:crypto` `scrypt` with `N=131072`, `r=8`, `p=1`)
 * and opaque session/API token generation & SHA-256 hashing.
 */

import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';

/** Default production scrypt CPU/memory cost (`2^17 = 131072`, `SEC7`). */
export const DEFAULT_SCRYPT_N = 131072;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const KEY_LEN = 64;
const SCRYPT_MAXMEM = 256 * 1024 * 1024;

function scryptAsync(
  password: string,
  salt: Buffer,
  N: number,
  r: number,
  p: number,
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, KEY_LEN, { N, r, p, maxmem: SCRYPT_MAXMEM }, (err, derived) => {
      if (err) reject(err);
      else resolve(derived);
    });
  });
}

/**
 * Hashes a plaintext password using `scrypt` with a 16-byte random salt,
 * encoding parameters alongside the digest (`scrypt$<N>$<r>$<p>$<saltHex>$<hashHex>`).
 */
export async function hashPassword(
  password: string,
  costN: number = DEFAULT_SCRYPT_N,
): Promise<string> {
  if (password.length < 8) {
    throw new Error('Password must be at least 8 characters long.');
  }
  const salt = randomBytes(16);
  const derived = await scryptAsync(password, salt, costN, SCRYPT_R, SCRYPT_P);
  return `scrypt$${costN}$${SCRYPT_R}$${SCRYPT_P}$${salt.toString('hex')}$${derived.toString('hex')}`;
}

/**
 * Verifies a plaintext password against a stored `scrypt$...` hash in constant time.
 */
export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[0] !== 'scrypt') return false;
  const N = Number.parseInt(parts[1], 10);
  const r = Number.parseInt(parts[2], 10);
  const p = Number.parseInt(parts[3], 10);
  if (!Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p)) return false;

  const salt = Buffer.from(parts[4], 'hex');
  const expected = Buffer.from(parts[5], 'hex');
  if (salt.length === 0 || expected.length !== KEY_LEN) return false;

  const actual = await scryptAsync(password, salt, N, r, p);
  return timingSafeEqual(actual, expected);
}

/** Generates a 32-byte cryptographically random URL-safe token (`sm_<base64url>`). */
export function generateOpaqueToken(prefix: string = 'sm_'): string {
  return `${prefix}${randomBytes(32).toString('base64url')}`;
}

/** Computes lowercase SHA-256 hex hash of a session cookie or Bearer API token. */
export function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}
