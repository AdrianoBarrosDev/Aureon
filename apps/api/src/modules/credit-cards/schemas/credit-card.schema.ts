import { z } from 'zod';

export const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const HEX_COLOR_REGEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export const createCreditCardSchema = z.object({
  name: z.string().trim().min(1, 'Nome do cartão é obrigatório').max(60),
  brand: z.enum(['visa', 'mastercard', 'elo', 'amex', 'other']).default('mastercard'),
  last_four: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'Últimos 4 dígitos devem conter exatamente 4 números'),
  limit_cents: z
    .number()
    .int('Limite deve ser um número inteiro em centavos')
    .positive('Limite deve ser maior que zero'),
  closing_day: z
    .number()
    .int()
    .min(1, 'Dia de fechamento deve estar entre 1 e 31')
    .max(31, 'Dia de fechamento deve estar entre 1 e 31'),
  due_day: z
    .number()
    .int()
    .min(1, 'Dia de vencimento deve estar entre 1 e 31')
    .max(31, 'Dia de vencimento deve estar entre 1 e 31'),
  color: z
    .string()
    .trim()
    .regex(HEX_COLOR_REGEX, 'Cor deve estar no formato hexadecimal (#RGB ou #RRGGBB)')
    .default('#133C2E'),
});

export const updateCreditCardSchema = createCreditCardSchema.partial();

export const payInvoiceSchema = z.object({
  paid_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data do pagamento deve estar no formato AAAA-MM-DD')
    .optional(),
  create_cash_transaction: z.boolean().default(true),
});
