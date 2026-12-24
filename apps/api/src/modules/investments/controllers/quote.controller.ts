import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../../../core/errors/app-error.js';
import { sendSuccess } from '../../../utils/response.js';
import { upsertAssetPriceSchema } from '../schemas/investment.schema.js';
import { QuoteService } from '../services/quote.service.js';

const priceHistoryQuerySchema = z.object({
  limit: z.coerce.number().int().positive().max(365).optional(),
});

function requireAssetId(req: Request): string {
  const id = req.params.id;
  if (!id || typeof id !== 'string' || id.trim().length === 0) {
    throw AppError.badRequest('ID do ativo é obrigatório', 'INVALID_ID');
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

export class QuoteController {
  constructor(private readonly service: QuoteService = new QuoteService()) {}

  updatePrice = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const assetId = requireAssetId(req);
      const payload = upsertAssetPriceSchema.parse(req.body);
      const saved = await this.service.updateManualPrice(userId, assetId, payload);
      sendSuccess(res, saved, 201);
    } catch (error) {
      next(error);
    }
  };

  getPriceHistory = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const assetId = requireAssetId(req);
      const { limit } = priceHistoryQuerySchema.parse(req.query);
      const history = await this.service.getPriceHistory(userId, assetId, limit);
      sendSuccess(res, history);
    } catch (error) {
      next(error);
    }
  };
}
