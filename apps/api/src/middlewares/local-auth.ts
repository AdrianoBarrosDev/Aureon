import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../core/errors/app-error.js';
import { AuthRepository } from '../modules/auth/auth.repository.js';
import { verifyPassword } from '../modules/auth/crypto.utils.js';

/**
 * Middleware that confirms the currently authenticated user's password (`body.currentPassword`)
 * before executing destructive operations such as JSON import or account deletion.
 */
export function createRequirePasswordConfirmation(authRepo = new AuthRepository()) {
  return async (req: Request, _res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.user) {
        next(AppError.unauthorized('Autenticação obrigatória.', 'AUTH_REQUIRED'));
        return;
      }

      const currentPassword =
        req.body && typeof req.body === 'object' && typeof req.body.currentPassword === 'string'
          ? req.body.currentPassword
          : undefined;

      if (!currentPassword || currentPassword.length === 0) {
        next(
          AppError.unauthorized(
            'Confirmação de senha atual obrigatória para executar esta operação.',
            'PASSWORD_CONFIRMATION_REQUIRED',
          ),
        );
        return;
      }

      const user = await authRepo.findById(req.user.id);
      if (!user || user.is_active !== 1 || !verifyPassword(currentPassword, user.password_hash)) {
        next(AppError.unauthorized('Senha atual inválida.', 'INVALID_PASSWORD'));
        return;
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export const requirePasswordConfirmation = createRequirePasswordConfirmation();
