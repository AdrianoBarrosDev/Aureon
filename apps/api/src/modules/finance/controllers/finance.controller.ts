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

function parseDeleteScope(rawScope: unknown): 'single' | 'future' | 'all' {
  if (rawScope === 'all' || rawScope === 'future') {
    return rawScope;
  }
  return 'single';
}

export class FinanceController {
  constructor(private readonly service: FinanceService = new FinanceService()) {}

  // --- Categories ---

  listCategories = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { type } = categoryTypeQuerySchema.parse(req.query);
      const categories = this.service.listCategories(type);
      sendSuccess(res, categories);
    } catch (error) {
      next(error);
    }
  };

  createCategory = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const payload = createCategorySchema.parse(req.body);
      const created = this.service.createCategory(payload);
      sendSuccess(res, created, 201);
    } catch (error) {
      next(error);
    }
  };

  updateCategory = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = requireParamId(req);
      const payload = updateCategorySchema.parse(req.body);
      const updated = this.service.updateCategory(id, payload);
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };

  deleteCategory = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = requireParamId(req);
      const reassign = req.query.reassign === 'true';
      const result = this.service.deleteCategory(id, { reassign });
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  // --- Incomes ---

  listIncomes = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const filters = financeFilterQuerySchema.parse(req.query);
      const incomes = this.service.listIncomes(filters);
      sendSuccess(res, incomes);
    } catch (error) {
      next(error);
    }
  };

  createIncome = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const payload = createIncomeSchema.parse(req.body);
      const created = this.service.createIncome(payload);
      sendSuccess(res, created, 201);
    } catch (error) {
      next(error);
    }
  };

  updateIncome = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = requireParamId(req);
      const payload = updateIncomeSchema.parse(req.body);
      const updated = this.service.updateIncome(id, payload);
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };

  deleteIncome = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = requireParamId(req);
      const scope = parseDeleteScope(req.query.scope);
      this.service.deleteIncome(id, scope);
      sendSuccess(res, { deleted: true });
    } catch (error) {
      next(error);
    }
  };

  // --- Expenses ---

  listExpenses = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const filters = expenseFilterQuerySchema.parse(req.query);
      const expenses = this.service.listExpenses(filters);
      sendSuccess(res, expenses);
    } catch (error) {
      next(error);
    }
  };

  createExpense = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const payload = createExpenseSchema.parse(req.body);
      const created = this.service.createExpense(payload);
      sendSuccess(res, created, 201);
    } catch (error) {
      next(error);
    }
  };

  updateExpense = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = requireParamId(req);
      const payload = updateExpenseSchema.parse(req.body);
      const updated = this.service.updateExpense(id, payload);
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };

  deleteExpense = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = requireParamId(req);
      const scope = parseDeleteScope(req.query.scope);
      this.service.deleteExpense(id, scope);
      sendSuccess(res, { deleted: true });
    } catch (error) {
      next(error);
    }
  };

  // --- Transactions ---

  listTransactions = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const filters = transactionFilterQuerySchema.parse(req.query);
      const transactions = this.service.listTransactions(filters);
      sendSuccess(res, transactions);
    } catch (error) {
      next(error);
    }
  };

  // --- Summary ---

  getSummary = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { year, month } = summaryQuerySchema.parse(req.query);
      const summary = this.service.getSummary(year, month);
      sendSuccess(res, summary);
    } catch (error) {
      next(error);
    }
  };

  getExpenseAnalytics = (req: Request, res: Response, next: NextFunction): void => {
    try {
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

      const analytics = this.service.getExpenseAnalytics({ mode, year, month });
      sendSuccess(res, analytics);
    } catch (error) {
      next(error);
    }
  };
}
