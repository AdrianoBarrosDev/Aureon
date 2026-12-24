import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../../../core/errors/app-error.js';
import { sendSuccess } from '../../../utils/response.js';
import { SettingsService } from '../services/settings.service.js';

const updateUserSettingsSchema = z.object({
  appCurrency: z.string().trim().min(3).max(3).optional(),
  cdiAnnualRate: z.number().positive('Taxa CDI deve ser maior que zero').max(200).optional(),
});

const updateSystemSettingsSchema = z.object({
  allowedOrigins: z.array(z.string().trim()).optional(),
  registrationMode: z.enum(['open', 'admin_only']).optional(),
});

export class SettingsController {
  constructor(private readonly service = new SettingsService()) {}

  getUserSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const settings = await this.service.getUserSettings(req.user!.id);
      sendSuccess(res, settings);
    } catch (error) {
      next(error);
    }
  };

  updateUserSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const parsed = updateUserSettingsSchema.safeParse(req.body);
      if (!parsed.success) {
        throw AppError.badRequest(
          'Dados de configuração inválidos.',
          'VALIDATION_ERROR',
          parsed.error.flatten().fieldErrors,
        );
      }

      const updated = await this.service.updateUserSettings(req.user!.id, parsed.data);
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };

  getSystemSettings = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const settings = await this.service.getSystemSettings();
      sendSuccess(res, settings);
    } catch (error) {
      next(error);
    }
  };

  updateSystemSettings = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const parsed = updateSystemSettingsSchema.safeParse(req.body);
      if (!parsed.success) {
        throw AppError.badRequest(
          'Dados de configuração do sistema inválidos.',
          'VALIDATION_ERROR',
          parsed.error.flatten().fieldErrors,
        );
      }

      const updated = await this.service.updateSystemSettings(parsed.data);
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };
}
