import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const isValidIsoDate = (value: string): boolean => {
  if (!isoDateRegex.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
};

export const assetTypeSchema = z.enum([
  'stock',
  'fii',
  'etf',
  'bdr',
  'fixed_income',
  'other',
]);

export const investmentTransactionTypeSchema = z.enum(['buy', 'sell']);

export const createAssetSchema = z.object({
  ticker: z
    .string()
    .trim()
    .min(1, 'Ticker é obrigatório')
    .max(20, 'Ticker deve ter no máximo 20 caracteres')
    .transform((val) => val.toUpperCase()),
  name: z
    .string()
    .trim()
    .min(1, 'Nome do ativo é obrigatório')
    .max(120, 'Nome deve ter no máximo 120 caracteres'),
  asset_type: assetTypeSchema,
  description: z
    .string()
    .trim()
    .max(500, 'Descrição deve ter no máximo 500 caracteres')
    .optional()
    .nullable(),
});

export const updateAssetSchema = z
  .object({
    ticker: z
      .string()
      .trim()
      .min(1, 'Ticker não pode ser vazio')
      .max(20, 'Ticker deve ter no máximo 20 caracteres')
      .transform((val) => val.toUpperCase())
      .optional(),
    name: z
      .string()
      .trim()
      .min(1, 'Nome não pode ser vazio')
      .max(120, 'Nome deve ter no máximo 120 caracteres')
      .optional(),
    asset_type: assetTypeSchema.optional(),
    description: z
      .string()
      .trim()
      .max(500, 'Descrição deve ter no máximo 500 caracteres')
      .optional()
      .nullable(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualização',
  });

export const createInvestmentTransactionSchema = z.object({
  asset_id: z.string().trim().min(1, 'Ativo é obrigatório'),
  transaction_type: investmentTransactionTypeSchema,
  quantity: z
    .number({ invalid_type_error: 'Quantidade deve ser numérica' })
    .finite('Quantidade deve ser finita')
    .positive('Quantidade deve ser maior que zero'),
  unit_price_cents: z
    .number({ invalid_type_error: 'Preço unitário deve ser numérico' })
    .int('Preço unitário em centavos deve ser inteiro')
    .positive('Preço unitário deve ser maior que zero'),
  fees_cents: z
    .number({ invalid_type_error: 'Taxas devem ser numéricas' })
    .int('Taxas em centavos devem ser inteiras')
    .nonnegative('Taxas não podem ser negativas')
    .optional()
    .default(0),
  transaction_date: z
    .string()
    .refine(isValidIsoDate, 'Data da operação deve estar no formato YYYY-MM-DD'),
  notes: z
    .string()
    .trim()
    .max(500, 'Observações devem ter no máximo 500 caracteres')
    .optional()
    .nullable(),
  record_cash_transaction: z.boolean().optional().default(true),
});

export const updateInvestmentTransactionSchema = z.object({
  transaction_date: z
    .string()
    .refine(isValidIsoDate, 'Data da operação deve estar no formato YYYY-MM-DD')
    .optional(),
  fees_cents: z
    .number({ invalid_type_error: 'Taxas devem ser numéricas' })
    .int('Taxas em centavos devem ser inteiras')
    .nonnegative('Taxas não podem ser negativas')
    .optional(),
  notes: z
    .string()
    .trim()
    .max(500, 'Observações devem ter no máximo 500 caracteres')
    .optional()
    .nullable(),
});

export const upsertAssetPriceSchema = z.object({
  price_cents: z
    .number({ invalid_type_error: 'Cotação deve ser numérica' })
    .int('Cotação em centavos deve ser inteira')
    .positive('Cotação deve ser maior que zero'),
  reference_date: z
    .string()
    .refine(isValidIsoDate, 'Data de referência deve estar no formato YYYY-MM-DD')
    .optional(),
});

export const transactionFilterQuerySchema = z
  .object({
    assetId: z.string().trim().min(1).optional(),
    transactionType: investmentTransactionTypeSchema.optional(),
    startDate: z.string().refine(isValidIsoDate, 'startDate inválido (YYYY-MM-DD)').optional(),
    endDate: z.string().refine(isValidIsoDate, 'endDate inválido (YYYY-MM-DD)').optional(),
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

export const assetFilterQuerySchema = z.object({
  assetType: assetTypeSchema.optional(),
  search: z.string().trim().optional(),
});
