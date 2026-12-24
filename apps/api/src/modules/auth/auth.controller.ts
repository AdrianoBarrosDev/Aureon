import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../core/errors/app-error.js';
import { resolveAuthenticatedUser } from '../../middlewares/auth.middleware.js';
import { sendSuccess } from '../../utils/response.js';
import {
  adminCreateUserSchema,
  adminDeleteUserSchema,
  adminUpdateUserSchema,
  changePasswordSchema,
  loginSchema,
  registerSchema,
  updateMeSchema,
} from './auth.schema.js';
import { AuthService } from './auth.service.js';
import {
  buildClearSessionCookie,
  buildSessionCookie,
  getSessionTtlSeconds,
  shouldUseSecureCookie,
} from './crypto.utils.js';

function requireParamUserId(req: Request): string {
  const id = req.params.id;
  if (!id || typeof id !== 'string' || id.trim().length === 0) {
    throw AppError.badRequest('ID do usuário é obrigatório.', 'INVALID_ID');
  }
  return id;
}

export class AuthController {
  constructor(private readonly service = new AuthService()) {}

  getStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const authenticatedUser = await resolveAuthenticatedUser(req);
      const status = await this.service.getStatus(authenticatedUser);
      sendSuccess(res, status);
    } catch (error) {
      next(error);
    }
  };

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = loginSchema.parse(req.body);
      const { user, token } = await this.service.login(parsed);

      res.setHeader(
        'Set-Cookie',
        buildSessionCookie(token, getSessionTtlSeconds(), shouldUseSecureCookie(req)),
      );
      sendSuccess(res, { user });
    } catch (error) {
      next(error);
    }
  };

  register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = registerSchema.parse(req.body);
      const { user, token } = await this.service.register(parsed);

      res.setHeader(
        'Set-Cookie',
        buildSessionCookie(token, getSessionTtlSeconds(), shouldUseSecureCookie(req)),
      );
      sendSuccess(res, { user }, 201);
    } catch (error) {
      next(error);
    }
  };

  logout = (req: Request, res: Response, next: NextFunction): void => {
    try {
      res.setHeader('Set-Cookie', buildClearSessionCookie(shouldUseSecureCookie(req)));
      sendSuccess(res, { loggedOut: true });
    } catch (error) {
      next(error);
    }
  };

  getMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const user = await this.service.getMe(req.user!.id);
      sendSuccess(res, { user });
    } catch (error) {
      next(error);
    }
  };

  updateMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = updateMeSchema.parse(req.body);
      const user = await this.service.updateMe(req.user!.id, parsed);
      sendSuccess(res, { user });
    } catch (error) {
      next(error);
    }
  };

  changePassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = changePasswordSchema.parse(req.body);
      const { user, token } = await this.service.changePassword(req.user!.id, parsed);

      res.setHeader(
        'Set-Cookie',
        buildSessionCookie(token, getSessionTtlSeconds(), shouldUseSecureCookie(req)),
      );
      sendSuccess(res, { user });
    } catch (error) {
      next(error);
    }
  };

  listUsers = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const users = await this.service.listUsers();
      sendSuccess(res, { users });
    } catch (error) {
      next(error);
    }
  };

  adminCreateUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = adminCreateUserSchema.parse(req.body);
      const user = await this.service.adminCreateUser(parsed);
      sendSuccess(res, { user }, 201);
    } catch (error) {
      next(error);
    }
  };

  adminUpdateUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const targetId = requireParamUserId(req);
      const parsed = adminUpdateUserSchema.parse(req.body);
      const user = await this.service.adminUpdateUser(req.user!.id, targetId, parsed);
      sendSuccess(res, { user });
    } catch (error) {
      next(error);
    }
  };

  adminDeleteUser = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const targetId = requireParamUserId(req);
      const parsed = adminDeleteUserSchema.parse(req.body);
      await this.service.adminDeleteUser(req.user!.id, targetId, parsed.currentPassword);
      sendSuccess(res, { deleted: true });
    } catch (error) {
      next(error);
    }
  };
}
