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

export class InvestmentController {
  constructor(private readonly service: InvestmentService = new InvestmentService()) {}

  // --- Assets ---

  listAssets = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const filters = assetFilterQuerySchema.parse(req.query);
      const assets = this.service.listAssets(filters);
      sendSuccess(res, assets);
    } catch (error) {
      next(error);
    }
  };

  getAssetById = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = requireParamId(req);
      const detail = this.service.getAssetById(id);
      sendSuccess(res, detail);
    } catch (error) {
      next(error);
    }
  };

  createAsset = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const payload = createAssetSchema.parse(req.body);
      const created = this.service.createAsset(payload);
      sendSuccess(res, created, 201);
    } catch (error) {
      next(error);
    }
  };

  updateAsset = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = requireParamId(req);
      const payload = updateAssetSchema.parse(req.body);
      const updated = this.service.updateAsset(id, payload);
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };

  deleteAsset = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = requireParamId(req);
      this.service.deleteAsset(id);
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

  recordTransaction = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const payload = createInvestmentTransactionSchema.parse(req.body);
      const result = this.service.recordTransaction(payload);
      sendSuccess(res, result, 201);
    } catch (error) {
      next(error);
    }
  };

  updateTransaction = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = requireParamId(req);
      const payload = updateInvestmentTransactionSchema.parse(req.body);
      const result = this.service.updateTransaction(id, payload);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  deleteTransaction = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = requireParamId(req);
      const result = this.service.deleteTransaction(id);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  // --- Portfolio ---

  getPortfolio = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      const portfolio = this.service.getPortfolio();
      sendSuccess(res, portfolio);
    } catch (error) {
      next(error);
    }
  };
}
