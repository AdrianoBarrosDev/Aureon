import type { NextFunction, Request, RequestHandler, Response } from 'express';
import { AppError } from '../core/errors/app-error.js';

export interface RateLimiterOptions {
  windowMs: number;
  max: number;
  message?: string;
  keyGenerator?: (req: Request) => string;
}

interface RateLimitEntry {
  count: number;
  resetAt: number;
}

export interface RateLimiterMiddleware extends RequestHandler {
  reset: () => void;
}

export function createRateLimiter(options: RateLimiterOptions): RateLimiterMiddleware {
  const store = new Map<string, RateLimitEntry>();
  const {
    windowMs,
    max,
    message = 'Muitas requisições. Tente novamente em instantes.',
    keyGenerator = (req: Request) => req.ip || req.socket.remoteAddress || 'unknown',
  } = options;

  const middleware: RateLimiterMiddleware = (
    req: Request,
    res: Response,
    next: NextFunction,
  ): void => {
    const now = Date.now();
    const key = keyGenerator(req);

    // Opportunistic cleanup to prevent unbounded memory growth
    if (store.size > 1000) {
      for (const [entryKey, entry] of store.entries()) {
        if (entry.resetAt <= now) {
          store.delete(entryKey);
        }
      }
    }

    let entry = store.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = {
        count: 0,
        resetAt: now + windowMs,
      };
      store.set(key, entry);
    }

    entry.count += 1;

    const remaining = Math.max(0, max - entry.count);
    const resetSeconds = Math.ceil((entry.resetAt - now) / 1000);

    res.setHeader('RateLimit-Limit', String(max));
    res.setHeader('RateLimit-Remaining', String(remaining));
    res.setHeader('RateLimit-Reset', String(resetSeconds));

    if (entry.count > max) {
      res.setHeader('Retry-After', String(resetSeconds));
      next(AppError.tooManyRequests(message, 'RATE_LIMIT_EXCEEDED'));
      return;
    }

    next();
  };

  middleware.reset = () => {
    store.clear();
  };

  return middleware;
}

export const generalRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 300,
  message: 'Limite de requisições da API excedido. Aguarde um minuto.',
});

export const sensitiveRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 10,
  message: 'Muitas tentativas em endpoint sensível. Aguarde um minuto.',
});

export const authRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 10,
  message: 'Muitas tentativas de autenticação. Aguarde um minuto antes de tentar novamente.',
  keyGenerator: (req: Request) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown';
    const body =
      req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const rawIdentifier =
      typeof body.identifier === 'string'
        ? body.identifier
        : typeof body.username === 'string'
          ? body.username
          : '';
    const normalizedIdentifier = rawIdentifier.trim().toLowerCase() || 'anonymous';
    return `${ip}:${normalizedIdentifier}`;
  },
});
