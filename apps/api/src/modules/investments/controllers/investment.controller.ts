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

  listAssets = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const filters = assetFilterQuerySchema.parse(req.query);
      const assets = await this.service.listAssets(userId, filters);
      sendSuccess(res, assets);
    } catch (error) {
      next(error);
    }
  };

  getAssetById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const detail = await this.service.getAssetById(userId, id);
      sendSuccess(res, detail);
    } catch (error) {
      next(error);
    }
  };

  createAsset = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const payload = createAssetSchema.parse(req.body);
      const created = await this.service.createAsset(userId, payload);
      sendSuccess(res, created, 201);
    } catch (error) {
      next(error);
    }
  };

  updateAsset = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const payload = updateAssetSchema.parse(req.body);
      const updated = await this.service.updateAsset(userId, id, payload);
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };

  deleteAsset = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      await this.service.deleteAsset(userId, id);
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

  recordTransaction = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const payload = createInvestmentTransactionSchema.parse(req.body);
      const result = await this.service.recordTransaction(userId, payload);
      sendSuccess(res, result, 201);
    } catch (error) {
      next(error);
    }
  };

  updateTransaction = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const payload = updateInvestmentTransactionSchema.parse(req.body);
      const result = await this.service.updateTransaction(userId, id, payload);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  deleteTransaction = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const id = requireParamId(req);
      const result = await this.service.deleteTransaction(userId, id);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  // --- Portfolio ---

  getPortfolio = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const portfolio = await this.service.getPortfolio(userId);
      sendSuccess(res, portfolio);
    } catch (error) {
      next(error);
    }
  };
}
