import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../core/errors/app-error.js';
import { prisma, type DbClient } from '../database/prisma.js';
import { AuthRepository } from '../modules/auth/auth.repository.js';
import {
  getOrCreateJwtSecret,
  parseCookies,
  SESSION_COOKIE_NAME,
  verifyJwt,
} from '../modules/auth/crypto.utils.js';
import type { AuthenticatedUser } from '../types/express.js';

export function extractAuthToken(req: Request): string | null {
  const authHeader = req.get('authorization');
  if (authHeader) {
    const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
    if (match?.[1] && match[1].trim().length > 0) {
      return match[1].trim();
    }
  }

  const cookies = parseCookies(req.headers.cookie);
  const sessionCookie = cookies[SESSION_COOKIE_NAME];
  if (sessionCookie && sessionCookie.trim().length > 0) {
    return sessionCookie.trim();
  }

  return null;
}

export async function resolveAuthenticatedUser(
  req: Request,
  db: DbClient = prisma,
  authRepo = new AuthRepository(),
): Promise<AuthenticatedUser | null> {
  const token = extractAuthToken(req);
  if (!token) {
    return null;
  }

  let secret: string;
  try {
    secret = await getOrCreateJwtSecret(db);
  } catch {
    return null;
  }

  const payload = verifyJwt(token, secret);
  if (!payload) {
    return null;
  }

  const user = await authRepo.findById(payload.sub, db);
  if (!user || user.is_active !== 1 || user.token_version !== payload.tv) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
    username: user.username,
    email: user.email,
    role: user.role,
  };
}

export function createRequireAuth(authRepo = new AuthRepository()) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      const token = extractAuthToken(req);
      if (!token) {
        next(AppError.unauthorized('Autenticação obrigatória.', 'AUTH_REQUIRED'));
        return;
      }

      const user = await resolveAuthenticatedUser(req, prisma, authRepo);
      if (!user) {
        next(AppError.unauthorized('Sessão inválida ou expirada.', 'INVALID_SESSION'));
        return;
      }

      req.user = user;
      next();
    } catch (error) {
      next(error);
    }
  };
}

export const requireAuth = createRequireAuth();

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    next(AppError.unauthorized('Autenticação obrigatória.', 'AUTH_REQUIRED'));
    return;
  }

  if (req.user.role !== 'admin') {
    next(AppError.forbidden('Acesso restrito a administradores.', 'ADMIN_REQUIRED'));
    return;
  }

  next();
}
