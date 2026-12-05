import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../../utils/response.js';
import {
  dashboardEventsQuerySchema,
  dashboardEvolutionQuerySchema,
  dashboardSummaryQuerySchema,
} from '../schemas/dashboard.schema.js';
import { DashboardService } from '../services/dashboard.service.js';

export class DashboardController {
  constructor(private readonly service: DashboardService = new DashboardService()) {}

  getSummary = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const query = dashboardSummaryQuerySchema.parse(req.query);
      const summary = this.service.getSummary(query.referenceDate);
      sendSuccess(res, summary);
    } catch (error) {
      next(error);
    }
  };

  getEvolution = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const query = dashboardEvolutionQuerySchema.parse(req.query);
      const evolution = this.service.getEvolution(query.period, query.referenceDate);
      sendSuccess(res, evolution);
    } catch (error) {
      next(error);
    }
  };

  getEvents = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const query = dashboardEventsQuerySchema.parse(req.query);
      const events = this.service.getUpcomingEvents(query.referenceDate, query.days);
      sendSuccess(res, events);
    } catch (error) {
      next(error);
    }
  };
}
