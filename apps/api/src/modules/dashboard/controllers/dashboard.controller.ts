import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../../core/errors/app-error.js';
import { sendSuccess } from '../../../utils/response.js';
import {
  dashboardEventsQuerySchema,
  dashboardEvolutionQuerySchema,
  dashboardSummaryQuerySchema,
} from '../schemas/dashboard.schema.js';
import { DashboardService } from '../services/dashboard.service.js';

function requireUserId(req: Request): string {
  const userId = req.user?.id;
  if (!userId) {
    throw AppError.unauthorized('Autenticação necessária', 'AUTH_REQUIRED');
  }
  return userId;
}

export class DashboardController {
  constructor(private readonly service: DashboardService = new DashboardService()) {}

  getSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const query = dashboardSummaryQuerySchema.parse(req.query);
      const summary = await this.service.getSummary(userId, query.referenceDate);
      sendSuccess(res, summary);
    } catch (error) {
      next(error);
    }
  };

  getEvolution = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const query = dashboardEvolutionQuerySchema.parse(req.query);
      const evolution = await this.service.getEvolution(userId, query.period, query.referenceDate);
      sendSuccess(res, evolution);
    } catch (error) {
      next(error);
    }
  };

  getEvents = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const query = dashboardEventsQuerySchema.parse(req.query);
      const events = await this.service.getUpcomingEvents(userId, query.referenceDate, query.days);
      sendSuccess(res, events);
    } catch (error) {
      next(error);
    }
  };
}
