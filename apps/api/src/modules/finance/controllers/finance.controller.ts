import type { Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import { AppError } from '../../../core/errors/app-error.js';
import { sendSuccess } from '../../../utils/response.js';
import {
  createCategorySchema,
  createExpenseSchema,
  createIncomeSchema,
  financeFilterQuerySchema,
  updateCategorySchema,
  updateExpenseSchema,
  updateIncomeSchema,
} from '../schemas/finance.schema.js';
import { FinanceService } from '../services/finance.service.js';

const categoryTypeQuerySchema = z.object({
  type: z.enum(['income', 'expense']).optional(),
});

const expenseFilterQuerySchema = financeFilterQuerySchema.and(
  z.object({
    paymentStatus: z.enum(['pending', 'paid']).optional(),
  }),
);

const transactionFilterQuerySchema = z
  .object({
    startDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    endDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    transactionType: z
      .enum(['inflow', 'outflow', 'investment_deposit', 'investment_withdrawal'])
      .optional(),
  })
  .refine(
    (data) => {
      if (data.startDate && data.endDate) {
        return data.startDate <= data.endDate;
      }
      return true;
    },
    {
      message: 'startDate deve ser anterior ou igual a endDate',
      path: ['startDate'],
    },
  );

const summaryQuerySchema = z.object({
  year: z.coerce.number().int().min(1900).max(2100).optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
});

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

function parseDeleteScope(rawScope: unknown): 'single' | 'future' | 'all' {
  if (rawScope === 'all' || rawScope === 'future') {
    return rawScope;
  }
  return 'single';
}

export class FinanceController {
  constructor(private readonly service: FinanceService = new FinanceService()) {}

  // --- Categories ---

  listCategories = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const { type } = categoryTypeQuerySchema.parse(req.query);
      const categories = await this.service.listCategories(userId, type);
      sendSuccess(res, categories);
    } catch (error) {
      next(error);
    }
  };

  createCategory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const payload = createCategorySchema.parse(req.body);
      const created = await this.service.createCategory(userId, payload);
      sendSuccess(res, created, 201);
    } catch (error) {
      next(error);
    }
  };

  updateCategory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const payload = updateCategorySchema.parse(req.body);
      const updated = await this.service.updateCategory(userId, id, payload);
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };

  deleteCategory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const reassign = req.query.reassign === 'true';
      const result = await this.service.deleteCategory(userId, id, { reassign });
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  // --- Incomes ---

  listIncomes = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const filters = financeFilterQuerySchema.parse(req.query);
      const incomes = await this.service.listIncomes(userId, filters);
      sendSuccess(res, incomes);
    } catch (error) {
      next(error);
    }
  };

  createIncome = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const payload = createIncomeSchema.parse(req.body);
      const created = await this.service.createIncome(userId, payload);
      sendSuccess(res, created, 201);
    } catch (error) {
      next(error);
    }
  };

  updateIncome = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const payload = updateIncomeSchema.parse(req.body);
      const updated = await this.service.updateIncome(userId, id, payload);
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };

  deleteIncome = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const scope = parseDeleteScope(req.query.scope);
      await this.service.deleteIncome(userId, id, scope);
      sendSuccess(res, { deleted: true });
    } catch (error) {
      next(error);
    }
  };

  // --- Expenses ---

  listExpenses = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const filters = expenseFilterQuerySchema.parse(req.query);
      const expenses = await this.service.listExpenses(userId, filters);
      sendSuccess(res, expenses);
    } catch (error) {
      next(error);
    }
  };

  createExpense = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const payload = createExpenseSchema.parse(req.body);
      const created = await this.service.createExpense(userId, payload);
      sendSuccess(res, created, 201);
    } catch (error) {
      next(error);
    }
  };

  updateExpense = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const payload = updateExpenseSchema.parse(req.body);
      const updated = await this.service.updateExpense(userId, id, payload);
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };

  deleteExpense = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const scope = parseDeleteScope(req.query.scope);
      await this.service.deleteExpense(userId, id, scope);
      sendSuccess(res, { deleted: true });
    } catch (error) {
      next(error);
    }
  };

  // --- Transactions ---

  listTransactions = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const filters = transactionFilterQuerySchema.parse(req.query);
      const transactions = await this.service.listTransactions(userId, filters);
      sendSuccess(res, transactions);
    } catch (error) {
      next(error);
    }
  };

  // --- Summary ---

  getSummary = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const { year, month } = summaryQuerySchema.parse(req.query);
      const summary = await this.service.getSummary(userId, year, month);
      sendSuccess(res, summary);
    } catch (error) {
      next(error);
    }
  };

  getExpenseAnalytics = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireUserId(req);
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

      const analytics = await this.service.getExpenseAnalytics(userId, { mode, year, month });
      sendSuccess(res, analytics);
    } catch (error) {
      next(error);
    }
  };
}
