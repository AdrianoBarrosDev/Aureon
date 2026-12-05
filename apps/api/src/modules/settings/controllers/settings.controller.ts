import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../../../core/errors/app-error.js';
import { sendSuccess } from '../../../utils/response.js';
import { SettingsService } from '../services/settings.service.js';

const updateSettingsSchema = z.object({
  requirePinOnStartup: z.boolean().optional(),
  allowedOrigins: z.array(z.string().trim()).optional(),
  appCurrency: z.string().trim().min(3).max(3).optional(),
});

const setPinSchema = z.object({
  pin: z.string().trim().min(4).max(12),
  currentPin: z.string().trim().optional(),
});

const verifyPinSchema = z.object({
  pin: z.string().trim().min(1),
});

export class SettingsController {
  constructor(private readonly service = new SettingsService()) {}

  getSettings = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      const settings = this.service.getPublicSettings();
      sendSuccess(res, settings);
    } catch (error) {
      next(error);
    }
  };

  updateSettings = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const parsed = updateSettingsSchema.safeParse(req.body);
      if (!parsed.success) {
        throw AppError.badRequest(
          'Dados de configuração inválidos.',
          'VALIDATION_ERROR',
          parsed.error.flatten().fieldErrors,
        );
      }

      const updated = this.service.updateSettings(parsed.data);
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };

  setPin = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const parsed = setPinSchema.safeParse(req.body);
      if (!parsed.success) {
        throw AppError.badRequest(
          'O PIN local deve conter entre 4 e 12 dígitos.',
          'INVALID_PIN_FORMAT',
          parsed.error.flatten().fieldErrors,
        );
      }

      this.service.setPin(parsed.data.pin, parsed.data.currentPin);
      sendSuccess(res, this.service.getPublicSettings());
    } catch (error) {
      next(error);
    }
  };

  removePin = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const currentPin =
        req.get('x-local-pin') ??
        (req.body && typeof req.body === 'object' && typeof req.body.currentPin === 'string'
          ? req.body.currentPin
          : '');

      this.service.removePin(currentPin);
      sendSuccess(res, this.service.getPublicSettings());
    } catch (error) {
      next(error);
    }
  };

  getAuthStatus = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      const settings = this.service.getPublicSettings();
      sendSuccess(res, {
        pinConfigured: settings.hasPin,
        requirePinOnStartup: settings.requirePinOnStartup,
      });
    } catch (error) {
      next(error);
    }
  };

  verifyPin = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const parsed = verifyPinSchema.safeParse(req.body);
      if (!parsed.success) {
        throw AppError.badRequest('Informe o PIN local.', 'PIN_REQUIRED');
      }

      if (!this.service.isPinConfigured()) {
        sendSuccess(res, { valid: true, pinConfigured: false });
        return;
      }

      const isValid = this.service.verifyPin(parsed.data.pin);
      if (!isValid) {
        throw AppError.unauthorized('PIN local inválido.', 'INVALID_PIN');
      }

      sendSuccess(res, { valid: true, pinConfigured: true });
    } catch (error) {
      next(error);
    }
  };
}
