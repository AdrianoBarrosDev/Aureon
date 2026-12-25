import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../../core/errors/app-error.js';
import { sendSuccess } from '../../../utils/response.js';
import {
  familyCardAnalyticsQuerySchema,
  familyCardInvoiceMonthSchema,
  familyCardsQuerySchema,
  familyDashboardEventsQuerySchema,
  familyDashboardEvolutionQuerySchema,
  familyDashboardSummaryQuerySchema,
  familyDividendsQuerySchema,
  familyExpensesQuerySchema,
  familyFinanceAnalyticsQuerySchema,
  familyFinanceSummaryQuerySchema,
  familyIncomesQuerySchema,
  familyInvestmentsQuerySchema,
} from '../schemas/family.schema.js';
import { FamilyOverviewService } from '../services/family-overview.service.js';

function requireParam(req: Request, key: string, label: string): string {
  const value = req.params[key];
  if (!value || typeof value !== 'string' || value.trim().length === 0) {
    throw AppError.badRequest(`${label} é obrigatório.`, 'INVALID_ID');
  }
  return value;
}

export class FamilyOverviewController {
  constructor(private readonly service = new FamilyOverviewService()) {}

  getFinanceSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = familyFinanceSummaryQuerySchema.parse(req.query);
      const summary = await this.service.getFinanceSummary(req.familyContext!.familyId, query);
      sendSuccess(res, summary);
    } catch (error) {
      next(error);
    }
  };

  listExpenses = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = familyExpensesQuerySchema.parse(req.query);
      const expenses = await this.service.listExpenses(req.familyContext!.familyId, query);
      sendSuccess(res, expenses);
    } catch (error) {
      next(error);
    }
  };

  listIncomes = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = familyIncomesQuerySchema.parse(req.query);
      const incomes = await this.service.listIncomes(req.familyContext!.familyId, query);
      sendSuccess(res, incomes);
    } catch (error) {
      next(error);
    }
  };

  getFinanceAnalytics = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = familyFinanceAnalyticsQuerySchema.parse(req.query);
      const analytics = await this.service.getFinanceAnalytics(req.familyContext!.familyId, query);
      sendSuccess(res, analytics);
    } catch (error) {
      next(error);
    }
  };

  listCreditCards = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = familyCardsQuerySchema.parse(req.query);
      const result = await this.service.listCreditCards(req.familyContext!.familyId, query);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  getCreditCardInvoiceDetails = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const cardId = requireParam(req, 'cardId', 'ID do cartão');
      const month = familyCardInvoiceMonthSchema.parse(requireParam(req, 'month', 'Mês da fatura'));
      const query = familyCardsQuerySchema.parse(req.query);
      const details = await this.service.getCreditCardInvoiceDetails(
        req.familyContext!.familyId,
        cardId,
        month,
        query.referenceDate,
      );
      sendSuccess(res, details);
    } catch (error) {
      next(error);
    }
  };

  getCreditCardAnalytics = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const cardId = requireParam(req, 'cardId', 'ID do cartão');
      const query = familyCardAnalyticsQuerySchema.parse(req.query);
      const analytics = await this.service.getCreditCardAnalytics(
        req.familyContext!.familyId,
        cardId,
        query,
      );
      sendSuccess(res, analytics);
    } catch (error) {
      next(error);
    }
  };

  getDashboardSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = familyDashboardSummaryQuerySchema.parse(req.query);
      const summary = await this.service.getDashboardSummary(req.familyContext!.familyId, query);
      sendSuccess(res, summary);
    } catch (error) {
      next(error);
    }
  };

  getDashboardEvolution = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const query = familyDashboardEvolutionQuerySchema.parse(req.query);
      const evolution = await this.service.getDashboardEvolution(
        req.familyContext!.familyId,
        query,
      );
      sendSuccess(res, evolution);
    } catch (error) {
      next(error);
    }
  };

  getDashboardEvents = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = familyDashboardEventsQuerySchema.parse(req.query);
      const events = await this.service.getDashboardEvents(req.familyContext!.familyId, query);
      sendSuccess(res, events);
    } catch (error) {
      next(error);
    }
  };

  getInvestmentsPortfolio = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const query = familyInvestmentsQuerySchema.parse(req.query);
      const portfolio = await this.service.getInvestmentsPortfolio(
        req.familyContext!.familyId,
        query,
      );
      sendSuccess(res, portfolio);
    } catch (error) {
      next(error);
    }
  };

  getFixedIncome = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = familyInvestmentsQuerySchema.parse(req.query);
      const fixedIncome = await this.service.getFixedIncome(req.familyContext!.familyId, query);
      sendSuccess(res, fixedIncome);
    } catch (error) {
      next(error);
    }
  };

  getDividends = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = familyDividendsQuerySchema.parse(req.query);
      const dividends = await this.service.getDividends(req.familyContext!.familyId, query);
      sendSuccess(res, dividends);
    } catch (error) {
      next(error);
    }
  };
}
