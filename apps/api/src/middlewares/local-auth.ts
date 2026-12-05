import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../core/errors/app-error.js';
import { SettingsService } from '../modules/settings/services/settings.service.js';

export function createRequireLocalPin(settingsService = new SettingsService()) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!settingsService.isPinConfigured()) {
      next();
      return;
    }

    const headerPin = req.get('x-local-pin');
    const bodyPin =
      req.body && typeof req.body === 'object' && typeof req.body.pin === 'string'
        ? req.body.pin
        : undefined;

    const pin = headerPin ?? bodyPin;

    if (!pin || pin.trim().length === 0) {
      next(
        AppError.unauthorized(
          'PIN local obrigatório para executar esta operação.',
          'PIN_REQUIRED',
        ),
      );
      return;
    }

    if (!settingsService.verifyPin(pin.trim())) {
      next(AppError.unauthorized('PIN local inválido.', 'INVALID_PIN'));
      return;
    }

    next();
  };
}

export const requireLocalPin = createRequireLocalPin();
