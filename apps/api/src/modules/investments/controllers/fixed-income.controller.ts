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

export class FixedIncomeController {
  constructor(private readonly service: FixedIncomeService = new FixedIncomeService()) {}

  list = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      const data = this.service.list();
      sendSuccess(res, data);
    } catch (error) {
      next(error);
    }
  };

  create = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const payload = createFixedIncomeSchema.parse(req.body);
      const created = this.service.create(payload);
      sendSuccess(res, created, 201);
    } catch (error) {
      next(error);
    }
  };

  redeem = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = req.params.id;
      if (!id || typeof id !== 'string') {
        throw AppError.badRequest('ID obrigatório', 'INVALID_ID');
      }
      const payload = redeemFixedIncomeSchema.parse(req.body);
      const result = this.service.redeem(id, payload);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  delete = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const id = req.params.id;
      if (!id || typeof id !== 'string') {
        throw AppError.badRequest('ID obrigatório', 'INVALID_ID');
      }
      const result = this.service.delete(id);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  getSettings = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      sendSuccess(res, { cdi_annual_rate: this.service.getCdiAnnualRate() });
    } catch (error) {
      next(error);
    }
  };

  updateSettings = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const payload = updateSettingsSchema.parse(req.body);
      const updated = this.service.updateSettings(payload.cdi_annual_rate);
      sendSuccess(res, updated);
    } catch (error) {
      next(error);
    }
  };
}
