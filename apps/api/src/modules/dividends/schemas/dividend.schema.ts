import { z } from 'zod';

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const isValidIsoDate = (value: string): boolean => {
  if (!isoDateRegex.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
};

export const dividendEventTypeSchema = z.enum([
  'dividend',
  'jcp',
  'fii_yield',
  'amortization',
  'other',
]);

export const dividendPaymentStatusSchema = z.enum([
  'announced',
  'pending',
  'paid',
  'cancelled',
]);

export const createDividendSchema = z.object({
  asset_id: z.string().trim().min(1, 'Ativo é obrigatório'),
  event_type: dividendEventTypeSchema,
  amount_per_unit_cents: z
    .number({ invalid_type_error: 'Valor por cota deve ser numérico' })
    .finite('Valor por cota deve ser finito')
    .positive('Valor por cota deve ser maior que zero'),
  quantity_reference: z
    .number({ invalid_type_error: 'Quantidade de referência deve ser numérica' })
    .finite('Quantidade deve ser finita')
    .positive('Quantidade deve ser maior que zero')
    .optional(),
  announcement_date: z
    .string()
    .refine(isValidIsoDate, 'Data de anúncio deve estar no formato YYYY-MM-DD')
    .optional()
    .nullable(),
  com_date: z
    .string()
    .refine(isValidIsoDate, 'Data-com deve estar no formato YYYY-MM-DD'),
  ex_date: z
    .string()
    .refine(isValidIsoDate, 'Data-ex deve estar no formato YYYY-MM-DD')
    .optional()
    .nullable(),
  payment_date: z
    .string()
    .refine(isValidIsoDate, 'Data de pagamento deve estar no formato YYYY-MM-DD'),
  payment_status: dividendPaymentStatusSchema.optional().default('announced'),
  notes: z
    .string()
    .trim()
    .max(500, 'Observações devem ter no máximo 500 caracteres')
    .optional()
    .nullable(),
});

export const updateDividendSchema = z
  .object({
    asset_id: z.string().trim().min(1, 'Ativo não pode ser vazio').optional(),
    event_type: dividendEventTypeSchema.optional(),
    amount_per_unit_cents: z
      .number({ invalid_type_error: 'Valor por cota deve ser numérico' })
      .finite('Valor por cota deve ser finito')
      .positive('Valor por cota deve ser maior que zero')
      .optional(),
    quantity_reference: z
      .number({ invalid_type_error: 'Quantidade de referência deve ser numérica' })
      .finite('Quantidade deve ser finita')
      .positive('Quantidade deve ser maior que zero')
      .optional(),
    announcement_date: z
      .string()
      .refine(isValidIsoDate, 'Data de anúncio deve estar no formato YYYY-MM-DD')
      .optional()
      .nullable(),
    com_date: z
      .string()
      .refine(isValidIsoDate, 'Data-com deve estar no formato YYYY-MM-DD')
      .optional(),
    ex_date: z
      .string()
      .refine(isValidIsoDate, 'Data-ex deve estar no formato YYYY-MM-DD')
      .optional()
      .nullable(),
    payment_date: z
      .string()
      .refine(isValidIsoDate, 'Data de pagamento deve estar no formato YYYY-MM-DD')
      .optional(),
    payment_status: dividendPaymentStatusSchema.optional(),
    notes: z
      .string()
      .trim()
      .max(500, 'Observações devem ter no máximo 500 caracteres')
      .optional()
      .nullable(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'Informe ao menos um campo para atualização',
  });

export const updateDividendStatusSchema = z.object({
  payment_status: dividendPaymentStatusSchema,
  payment_date: z
    .string()
    .refine(isValidIsoDate, 'Data de pagamento deve estar no formato YYYY-MM-DD')
    .optional(),
});

export const dividendFilterQuerySchema = z.object({
  assetId: z.string().trim().optional(),
  eventType: dividendEventTypeSchema.optional(),
  paymentStatus: dividendPaymentStatusSchema.optional(),
  year: z.coerce.number().int().min(1900).max(2100).optional(),
  startDate: z
    .string()
    .refine(isValidIsoDate, 'startDate deve estar no formato YYYY-MM-DD')
    .optional(),
  endDate: z
    .string()
    .refine(isValidIsoDate, 'endDate deve estar no formato YYYY-MM-DD')
    .optional(),
});

export const dividendUpcomingQuerySchema = z.object({
  currentDate: z
    .string()
    .refine(isValidIsoDate, 'currentDate deve estar no formato YYYY-MM-DD')
    .optional(),
  year: z.coerce.number().int().min(1900).max(2100).optional(),
});

export const dividendHistoryQuerySchema = z.object({
  year: z.coerce.number().int().min(1900).max(2100).optional(),
});
