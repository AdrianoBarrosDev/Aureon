import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../../core/errors/app-error.js';
import { sendSuccess } from '../../../utils/response.js';
import {
  createDividendSchema,
  dividendFilterQuerySchema,
  dividendHistoryQuerySchema,
  dividendUpcomingQuerySchema,
  updateDividendSchema,
  updateDividendStatusSchema,
} from '../schemas/dividend.schema.js';
import { DividendService } from '../services/dividend.service.js';

function requireParamId(req: Request): string {
  const id = req.params.id;
  if (!id || typeof id !== 'string' || id.trim().length === 0) {
    throw AppError.badRequest('ID do recurso é obrigatório', 'INVALID_ID');
  }
  return id;
}

function requireUserId(req: Request): string {
  const userId = req.user?.id;
  if (!userId) {
    throw AppError.unauthorized('Autenticação necessária', 'AUTH_REQUIRED');
  }
  return userId;
}

export class DividendController {
  constructor(private readonly service: DividendService = new DividendService()) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const filters = dividendFilterQuerySchema.parse(req.query);
      const dividends = await this.service.listDividends(userId, filters);
      sendSuccess(res, dividends);
    } catch (error) {
      next(error);
    }
  };

  getUpcoming = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const query = dividendUpcomingQuerySchema.parse(req.query);
      const result = await this.service.getUpcoming(userId, query.currentDate, query.year);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  getHistory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const query = dividendHistoryQuerySchema.parse(req.query);
      const result = await this.service.getHistory(userId, query.year);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const dividend = await this.service.getDividendById(userId, id);
      sendSuccess(res, dividend);
    } catch (error) {
      next(error);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const payload = createDividendSchema.parse(req.body);
      const created = await this.service.createDividend(userId, payload);
      sendSuccess(res, created, 201);
    } catch (error) {
      next(error);
    }
  };

  update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const payload = updateDividendSchema.parse(req.body);
      const updated = await this.service.updateDividend(userId, id, payload);
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };

  updateStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const payload = updateDividendStatusSchema.parse(req.body);
      const updated = await this.service.updateStatus(userId, id, payload);
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };

  remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      await this.service.deleteDividend(userId, id);
      sendSuccess(res, { deleted: true });
    } catch (error) {
      next(error);
    }
  };
}
