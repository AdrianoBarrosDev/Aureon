import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { AppError } from '../core/errors/app-error.js';
import { SettingsService } from '../modules/settings/services/settings.service.js';

function isValidIpv4Octet(value: string): boolean {
  if (!/^\d{1,3}$/.test(value)) {
    return false;
  }
  const num = Number(value);
  return num >= 0 && num <= 255;
}

export function isLocalHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '');

  if (
    normalized === 'localhost' ||
    normalized === '127.0.0.1' ||
    normalized === '::1' ||
    normalized === '::ffff:127.0.0.1'
  ) {
    return true;
  }

  const parts = normalized.split('.');
  if (parts.length !== 4 || !parts.every(isValidIpv4Octet)) {
    return false;
  }

  const [a, b] = parts.map(Number);

  if (a === undefined || b === undefined) {
    return false;
  }

  // 10.0.0.0/8
  if (a === 10) {
    return true;
  }

  // 172.16.0.0/12 (172.16.0.0 - 172.31.255.255)
  if (a === 172 && b >= 16 && b <= 31) {
    return true;
  }

  // 192.168.0.0/16
  if (a === 192 && b === 168) {
    return true;
  }

  return false;
}

function extractHostnameFromHostHeader(hostHeader: string): string | null {
  const trimmed = hostHeader.trim();
  if (!trimmed) {
    return null;
  }

  // Handle IPv6 like [::1]:3000 or [::1]
  if (trimmed.startsWith('[')) {
    const closingBracket = trimmed.indexOf(']');
    if (closingBracket === -1) {
      return null;
    }
    return trimmed.slice(1, closingBracket);
  }

  // Handle host:port or host
  const colonCount = (trimmed.match(/:/g) ?? []).length;
  if (colonCount > 1) {
    // Raw IPv6 without brackets
    return trimmed;
  }

  const [hostname] = trimmed.split(':');
  return hostname || null;
}

function parseCsvEnv(value: string | undefined): string[] {
  if (!value) {
    return [];
  }
  return value
    .split(',')
    .map((item) => item.trim())
    .filter((item) => item.length > 0);
}

async function getConfiguredAllowedOrigins(settingsService: SettingsService): Promise<string[]> {
  const envOrigins = parseCsvEnv(env.CORS_ALLOWED_ORIGINS);
  try {
    const dbOrigins = await settingsService.getAllowedOrigins();
    return Array.from(new Set([...envOrigins, ...dbOrigins]));
  } catch {
    return envOrigins;
  }
}

function isOriginAllowed(origin: string, allowedOrigins: string[]): boolean {
  if (allowedOrigins.includes(origin)) {
    return true;
  }

  try {
    const parsed = new URL(origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    return isLocalHostname(parsed.hostname);
  } catch {
    return false;
  }
}

export function createOriginValidator(settingsService = new SettingsService()) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const allowedOrigins = await getConfiguredAllowedOrigins(settingsService);
      const allowedHosts = parseCsvEnv(env.ALLOWED_HOSTS);
      const isCloudProduction = process.env.VERCEL === '1' || env.NODE_ENV === 'production';

      const hostHeader = req.get('host');
      if (hostHeader) {
        const hostname = extractHostnameFromHostHeader(hostHeader);
        const matchesAllowedHost = (host: string): boolean => {
          const normalizedHost = host.toLowerCase();
          if (allowedHosts.some((allowed) => allowed.toLowerCase() === normalizedHost)) {
            return true;
          }
          return allowedOrigins.some((allowed) => {
            try {
              return new URL(allowed).hostname.toLowerCase() === normalizedHost;
            } catch {
              return allowed.toLowerCase() === normalizedHost;
            }
          });
        };

        const hostAllowed =
          hostname !== null &&
          (isCloudProduction
            ? allowedHosts.length === 0 || isLocalHostname(hostname) || matchesAllowedHost(hostname)
            : isLocalHostname(hostname) || matchesAllowedHost(hostname));

        if (!hostAllowed) {
          next(
            AppError.forbidden(
              'Acesso bloqueado: cabeçalho Host não permitido.',
              'FORBIDDEN_HOST',
            ),
          );
          return;
        }
      }

      const originHeader = req.get('origin');
      if (originHeader !== undefined) {
        if (!isOriginAllowed(originHeader, allowedOrigins)) {
          next(
            AppError.forbidden(
              'Acesso bloqueado: cabeçalho Origin não permitido.',
              'FORBIDDEN_ORIGIN',
            ),
          );
          return;
        }

        res.setHeader('Access-Control-Allow-Origin', originHeader);
        res.setHeader('Access-Control-Allow-Credentials', 'true');
        res.setHeader('Vary', 'Origin');
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
      }

      if (req.method === 'OPTIONS') {
        res.status(204).end();
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export const originValidator = createOriginValidator();
