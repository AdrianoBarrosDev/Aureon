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

export class DividendController {
  constructor(private readonly service: DividendService = new DividendService()) {}

  list = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const filters = dividendFilterQuerySchema.parse(req.query);
      const dividends = this.service.listDividends(filters);
      sendSuccess(res, dividends);
    } catch (error) {
      next(error);
    }
  };

  getUpcoming = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const query = dividendUpcomingQuerySchema.parse(req.query);
      const result = this.service.getUpcoming(query.currentDate, query.year);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  getHistory = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const query = dividendHistoryQuerySchema.parse(req.query);
      const result = this.service.getHistory(query.year);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  getById = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = requireParamId(req);
      const dividend = this.service.getDividendById(id);
      sendSuccess(res, dividend);
    } catch (error) {
      next(error);
    }
  };

  create = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const payload = createDividendSchema.parse(req.body);
      const created = this.service.createDividend(payload);
      sendSuccess(res, created, 201);
    } catch (error) {
      next(error);
    }
  };

  update = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = requireParamId(req);
      const payload = updateDividendSchema.parse(req.body);
      const updated = this.service.updateDividend(id, payload);
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };

  updateStatus = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = requireParamId(req);
      const payload = updateDividendStatusSchema.parse(req.body);
      const updated = this.service.updateStatus(id, payload);
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };

  remove = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = requireParamId(req);
      this.service.deleteDividend(id);
      sendSuccess(res, { deleted: true });
    } catch (error) {
      next(error);
    }
  };
}
