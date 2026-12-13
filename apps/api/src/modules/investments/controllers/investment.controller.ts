import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../../../core/errors/app-error.js';
import { sendSuccess } from '../../../utils/response.js';
import {
  assetFilterQuerySchema,
  createAssetSchema,
  createInvestmentTransactionSchema,
  transactionFilterQuerySchema,
  updateAssetSchema,
  updateInvestmentTransactionSchema,
} from '../schemas/investment.schema.js';
import { InvestmentService } from '../services/investment.service.js';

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

export class InvestmentController {
  constructor(private readonly service: InvestmentService = new InvestmentService()) {}

  // --- Assets ---

  listAssets = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = requireUserId(req);
      const filters = assetFilterQuerySchema.parse(req.query);
      const assets = this.service.listAssets(userId, filters);
      sendSuccess(res, assets);
    } catch (error) {
      next(error);
    }
  };

  getAssetById = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const detail = this.service.getAssetById(userId, id);
      sendSuccess(res, detail);
    } catch (error) {
      next(error);
    }
  };

  createAsset = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = requireUserId(req);
      const payload = createAssetSchema.parse(req.body);
      const created = this.service.createAsset(userId, payload);
      sendSuccess(res, created, 201);
    } catch (error) {
      next(error);
    }
  };

  updateAsset = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const payload = updateAssetSchema.parse(req.body);
      const updated = this.service.updateAsset(userId, id, payload);
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };

  deleteAsset = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      this.service.deleteAsset(userId, id);
      sendSuccess(res, { deleted: true });
    } catch (error) {
      next(error);
    }
  };

  // --- Transactions ---

  listTransactions = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = requireUserId(req);
      const filters = transactionFilterQuerySchema.parse(req.query);
      const transactions = this.service.listTransactions(userId, filters);
      sendSuccess(res, transactions);
    } catch (error) {
      next(error);
    }
  };

  recordTransaction = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = requireUserId(req);
      const payload = createInvestmentTransactionSchema.parse(req.body);
      const result = this.service.recordTransaction(userId, payload);
      sendSuccess(res, result, 201);
    } catch (error) {
      next(error);
    }
  };

  updateTransaction = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const payload = updateInvestmentTransactionSchema.parse(req.body);
      const result = this.service.updateTransaction(userId, id, payload);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  deleteTransaction = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const result = this.service.deleteTransaction(userId, id);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  // --- Portfolio ---

  getPortfolio = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const userId = requireUserId(req);
      const portfolio = this.service.getPortfolio(userId);
      sendSuccess(res, portfolio);
    } catch (error) {
      next(error);
    }
  };
}
