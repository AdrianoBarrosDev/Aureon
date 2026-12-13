import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { Request } from 'express';
import { env } from '../../config/env.js';
import { getDatabase } from '../../database/connection.js';
import type { JwtPayload, UserRole } from './types/index.js';

export const SESSION_COOKIE_NAME = 'aureon_session';
const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const MAX_SCRYPT_N = 1048576;
const MAX_SCRYPT_R = 32;
const MAX_SCRYPT_P = 16;
const AUTH_JWT_SECRET_KEY = 'auth_jwt_secret';

/**
 * Generates a scrypt password hash compatible with the local seed format:
 * `scrypt$N$r$p$salt$hashHex`.
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedHex = crypto
    .scryptSync(password, salt, SCRYPT_KEYLEN, {
      N: SCRYPT_N,
      r: SCRYPT_R,
      p: SCRYPT_P,
    })
    .toString('hex');

  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derivedHex}`;
}

/**
 * Verifies a plaintext password against a stored scrypt hash using timing-safe comparison.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 6) {
    return false;
  }

  const [algorithm, nStr, rStr, pStr, salt, expectedHex] = parts;
  if (algorithm !== 'scrypt' || !nStr || !rStr || !pStr || !salt || !expectedHex) {
    return false;
  }

  const N = Number(nStr);
  const r = Number(rStr);
  const p = Number(pStr);

  if (
    !Number.isInteger(N) ||
    !Number.isInteger(r) ||
    !Number.isInteger(p) ||
    N <= 1 ||
    N > MAX_SCRYPT_N ||
    r <= 0 ||
    r > MAX_SCRYPT_R ||
    p <= 0 ||
    p > MAX_SCRYPT_P
  ) {
    return false;
  }

  if (!/^[a-f0-9]+$/i.test(expectedHex) || expectedHex.length % 2 !== 0) {
    return false;
  }

  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (expectedBuf.length === 0) {
    return false;
  }

  try {
    const derivedBuf = crypto.scryptSync(password, salt, expectedBuf.length, { N, r, p });
    if (derivedBuf.length !== expectedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(derivedBuf, expectedBuf);
  } catch {
    return false;
  }
}

export function getSessionTtlSeconds(): number {
  return env.AUTH_SESSION_TTL_HOURS * 60 * 60;
}

/**
 * Returns the configured JWT secret or generates and persists a 64-byte CSPRNG secret
 * in `system_settings` so sessions survive restarts without storing secrets in Git.
 */
export function getOrCreateJwtSecret(db: DatabaseSync = getDatabase()): string {
  if (env.AUTH_JWT_SECRET) {
    return env.AUTH_JWT_SECRET;
  }

  const existing = db
    .prepare('SELECT value FROM system_settings WHERE key = ?')
    .get(AUTH_JWT_SECRET_KEY) as { value?: string } | undefined;

  if (existing?.value && existing.value.trim().length >= 32) {
    return existing.value;
  }

  const generated = crypto.randomBytes(64).toString('hex');
  db.prepare(
    `INSERT OR IGNORE INTO system_settings (key, value, updated_at)
     VALUES (?, ?, datetime('now'))`,
  ).run(AUTH_JWT_SECRET_KEY, generated);

  const persisted = db
    .prepare('SELECT value FROM system_settings WHERE key = ?')
    .get(AUTH_JWT_SECRET_KEY) as { value?: string } | undefined;

  return persisted?.value && persisted.value.trim().length >= 32 ? persisted.value : generated;
}

function encodeBase64Url(input: string): string {
  return Buffer.from(input, 'utf8').toString('base64url');
}

function decodeBase64Url(input: string): string {
  return Buffer.from(input, 'base64url').toString('utf8');
}

export function signJwt(
  payload: { sub: string; tv: number; role: UserRole },
  secret: string,
  ttlSeconds: number = getSessionTtlSeconds(),
): string {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const fullPayload: JwtPayload = {
    sub: payload.sub,
    tv: payload.tv,
    role: payload.role,
    iat: nowSeconds,
    exp: nowSeconds + ttlSeconds,
  };

  const headerPart = encodeBase64Url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payloadPart = encodeBase64Url(JSON.stringify(fullPayload));
  const signingInput = `${headerPart}.${payloadPart}`;
  const signaturePart = crypto
    .createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64url');

  return `${signingInput}.${signaturePart}`;
}

export function verifyJwt(token: string, secret: string): JwtPayload | null {
  const parts = token.split('.');
  if (parts.length !== 3) {
    return null;
  }

  const [headerPart, payloadPart, signaturePart] = parts;
  if (!headerPart || !payloadPart || !signaturePart) {
    return null;
  }

  const signingInput = `${headerPart}.${payloadPart}`;
  const expectedSignature = crypto
    .createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64url');

  const actualSigBuf = Buffer.from(signaturePart, 'utf8');
  const expectedSigBuf = Buffer.from(expectedSignature, 'utf8');
  if (actualSigBuf.length !== expectedSigBuf.length) {
    return null;
  }

  if (!crypto.timingSafeEqual(actualSigBuf, expectedSigBuf)) {
    return null;
  }

  try {
    const header = JSON.parse(decodeBase64Url(headerPart)) as { alg?: unknown; typ?: unknown };
    if (header.alg !== 'HS256' || (header.typ !== undefined && header.typ !== 'JWT')) {
      return null;
    }

    const payload = JSON.parse(decodeBase64Url(payloadPart)) as Record<string, unknown>;
    if (
      typeof payload.sub !== 'string' ||
      payload.sub.length === 0 ||
      typeof payload.tv !== 'number' ||
      !Number.isInteger(payload.tv) ||
      (payload.role !== 'admin' && payload.role !== 'member') ||
      typeof payload.iat !== 'number' ||
      typeof payload.exp !== 'number'
    ) {
      return null;
    }

    const nowSeconds = Math.floor(Date.now() / 1000);
    if (payload.exp <= nowSeconds) {
      return null;
    }

    return {
      sub: payload.sub,
      tv: payload.tv,
      role: payload.role,
      iat: payload.iat,
      exp: payload.exp,
    };
  } catch {
    return null;
  }
}

export function parseCookies(cookieHeader: string | undefined): Record<string, string> {
  if (!cookieHeader) {
    return {};
  }

  const result: Record<string, string> = {};
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex <= 0) {
      continue;
    }

    const rawKey = pair.slice(0, eqIndex).trim();
    const rawVal = pair.slice(eqIndex + 1).trim();
    if (!rawKey) {
      continue;
    }

    try {
      result[decodeURIComponent(rawKey)] = decodeURIComponent(rawVal);
    } catch {
      result[rawKey] = rawVal;
    }
  }

  return result;
}

export function shouldUseSecureCookie(req: Request): boolean {
  if (env.COOKIE_SECURE === 'true') {
    return true;
  }
  if (env.COOKIE_SECURE === 'false') {
    return false;
  }

  const forwardedProto = req.get('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  return Boolean(req.secure || forwardedProto === 'https');
}

export function buildSessionCookie(
  token: string,
  maxAgeSeconds: number = getSessionTtlSeconds(),
  secure: boolean = false,
): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];
  if (secure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export function buildClearSessionCookie(secure: boolean = false): string {
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT',
  ];
  if (secure) {
    parts.push('Secure');
  }
  return parts.join('; ');
}
