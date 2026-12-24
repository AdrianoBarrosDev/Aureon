import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../../../core/errors/app-error.js';
import { sendSuccess } from '../../../utils/response.js';
import { FixedIncomeService } from '../services/fixed-income.service.js';

const createFixedIncomeSchema = z.object({
  name: z.string().trim().min(1, 'Nome é obrigatório').max(120),
  institution: z.string().trim().max(120).optional().nullable(),
  product_type: z.enum(['cdb', 'lci_lca', 'tesouro', 'other']),
  indexer: z.enum(['cdi', 'selic', 'ipca', 'prefixado']),
  rate_value: z.number().positive('Taxa deve ser maior que zero'),
  principal_cents: z.number().int().positive('Valor aplicado deve ser maior que zero'),
  application_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato YYYY-MM-DD'),
  maturity_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Vencimento deve estar no formato YYYY-MM-DD')
    .optional()
    .nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  record_cash_transaction: z.boolean().optional().default(true),
});

const updateSettingsSchema = z.object({
  cdi_annual_rate: z.number().positive('Taxa CDI deve ser maior que zero').max(200),
});

const redeemFixedIncomeSchema = z.object({
  yield_cents: z.number().int(),
  redeem_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data deve estar no formato YYYY-MM-DD')
    .optional(),
});

function requireUserId(req: Request): string {
  const userId = req.user?.id;
  if (!userId) {
    throw AppError.unauthorized('Autenticação necessária', 'AUTH_REQUIRED');
  }
  return userId;
}

export class FixedIncomeController {
  constructor(private readonly service: FixedIncomeService = new FixedIncomeService()) {}

  list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const data = await this.service.list(userId);
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  };

  create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const payload = createFixedIncomeSchema.parse(req.body);
      const created = await this.service.create(userId, payload);
      sendSuccess(res, created, 201);
    } catch (error) {
      next(error);
    }
  };

  redeem = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const id = req.params.id;
      if (!id || typeof id !== 'string') {
        throw AppError.badRequest('ID obrigatório', 'INVALID_ID');
      }
      const payload = redeemFixedIncomeSchema.parse(req.body);
      const result = await this.service.redeem(userId, id, payload);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  delete = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const id = req.params.id;
      if (!id || typeof id !== 'string') {
        throw AppError.badRequest('ID obrigatório', 'INVALID_ID');
      }
      const result = await this.service.delete(userId, id);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  getSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const cdiAnnualRate = await this.service.getCdiAnnualRate(userId);
      sendSuccess(res, { cdi_annual_rate: cdiAnnualRate });
    } catch (error) {
      next(error);
    }
  };

  updateSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = requireUserId(req);
      const payload = updateSettingsSchema.parse(req.body);
      const updated = await this.service.updateSettings(userId, payload.cdi_annual_rate);
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };
}
