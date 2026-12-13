import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../../core/errors/app-error.js';
import { sendSuccess } from '../../../utils/response.js';
import {
  createCreditCardSchema,
  MONTH_REGEX,
  payInvoiceSchema,
  updateCreditCardSchema,
} from '../schemas/credit-card.schema.js';
import { CreditCardService } from '../services/credit-card.service.js';

function requireParamId(req: Request): string {
  const id = req.params.id;
  if (!id || typeof id !== 'string' || id.trim().length === 0) {
    throw AppError.badRequest('ID do cartão é obrigatório', 'INVALID_ID');
  }
  return id;
}

function requireParamMonth(req: Request): string {
  const month = req.params.month;
  if (!month || typeof month !== 'string' || !MONTH_REGEX.test(month)) {
    throw AppError.badRequest('Mês da fatura deve estar no formato YYYY-MM', 'INVALID_MONTH');
  }
  return month;
}

function requireUserId(req: Request): string {
  const userId = req.user?.id;
  if (!userId) {
    throw AppError.unauthorized('Autenticação necessária', 'AUTH_REQUIRED');
  }
  return userId;
}

export class CreditCardController {
  constructor(private readonly service = new CreditCardService()) {}

  listCards = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = requireUserId(req);
      const data = this.service.listCards(userId);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  };

  listAlerts = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = requireUserId(req);
      const alerts = this.service.listAlerts(userId);
      sendSuccess(res, alerts);
    } catch (error) {
      next(error);
    }
  };

  createCard = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = requireUserId(req);
      const parsed = createCreditCardSchema.parse(req.body);
      const card = this.service.createCard(userId, parsed);
      sendSuccess(res, card, 201);
    } catch (error) {
      next(error);
    }
  };

  updateCard = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const parsed = updateCreditCardSchema.parse(req.body);
      const card = this.service.updateCard(userId, id, parsed);
      sendSuccess(res, card);
    } catch (error) {
      next(error);
    }
  };

  deleteCard = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      this.service.deleteCard(userId, id);
      sendSuccess(res, { deleted: true });
    } catch (error) {
      next(error);
    }
  };

  getInvoice = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const month = requireParamMonth(req);
      const details = this.service.getInvoiceDetails(userId, id, month);
      sendSuccess(res, details);
    } catch (error) {
      next(error);
    }
  };

  payInvoice = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const month = requireParamMonth(req);
      const parsed = payInvoiceSchema.parse(req.body ?? {});
      const details = this.service.payInvoice(userId, id, month, parsed);
      sendSuccess(res, details);
    } catch (error) {
      next(error);
    }
  };

  reopenInvoice = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const month = requireParamMonth(req);
      const details = this.service.reopenInvoice(userId, id, month);
      sendSuccess(res, details);
    } catch (error) {
      next(error);
    }
  };

  getAnalytics = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const now = new Date();
      const rawMode = typeof req.query.mode === 'string' ? req.query.mode : 'year';
      const mode = rawMode === 'month' ? 'month' : 'year';

      const parsedYear = Number(req.query.year);
      const year =
        Number.isInteger(parsedYear) && parsedYear >= 2000 && parsedYear <= 2100
          ? parsedYear
          : now.getFullYear();

      const parsedMonth = Number(req.query.month);
      const month =
        mode === 'month'
          ? Number.isInteger(parsedMonth) && parsedMonth >= 1 && parsedMonth <= 12
            ? parsedMonth
            : now.getMonth() + 1
          : undefined;

      const analytics = this.service.getAnalytics(userId, id, { mode, year, month });
      sendSuccess(res, analytics);
    } catch (error) {
      next(error);
    }
  };
}
