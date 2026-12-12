import { z } from 'zod';

export const MONTH_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;
const HEX_COLOR_REGEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

const baseCreditCardSchema = z.object({
  name: z.string().trim().min(1, 'Nome do cartão é obrigatório').max(60),
  brand: z.enum(['visa', 'mastercard', 'elo', 'amex', 'other', 'vr']).default('mastercard'),
  last_four: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'Últimos 4 dígitos devem conter exatamente 4 números'),
  limit_cents: z
    .number()
    .int('Limite deve ser um número inteiro em centavos')
    .positive('Limite deve ser maior que zero'),
  initial_balance_cents: z
    .number()
    .int('Saldo inicial deve ser um número inteiro em centavos')
    .min(0, 'Saldo inicial não pode ser negativo')
    .default(0),
  closing_day: z
    .number()
    .int()
    .min(1, 'Dia de fechamento deve estar entre 1 e 31')
    .max(31, 'Dia de fechamento deve estar entre 1 e 31')
    .nullable()
    .optional(),
  due_day: z
    .number()
    .int()
    .min(1, 'Dia de vencimento deve estar entre 1 e 31')
    .max(31, 'Dia de vencimento deve estar entre 1 e 31')
    .nullable()
    .optional(),
  recharge_day: z
    .number()
    .int()
    .min(1, 'Dia de recarga deve estar entre 1 e 31')
    .max(31, 'Dia de recarga deve estar entre 1 e 31')
    .nullable()
    .optional(),
  color: z
    .string()
    .trim()
    .regex(HEX_COLOR_REGEX, 'Cor deve estar no formato hexadecimal (#RGB ou #RRGGBB)')
    .default('#133C2E'),
});

export const createCreditCardSchema = baseCreditCardSchema.superRefine((data, ctx) => {
  if (data.brand === 'vr') {
    if (!data.recharge_day) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Dia de recarga é obrigatório para cartão VR',
        path: ['recharge_day'],
      });
    }
  } else {
    if (!data.closing_day) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Dia de fechamento é obrigatório',
        path: ['closing_day'],
      });
    }
    if (!data.due_day) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Dia de vencimento é obrigatório',
        path: ['due_day'],
      });
    }
  }
});

export const updateCreditCardSchema = baseCreditCardSchema.partial();

export const payInvoiceSchema = z.object({
  paid_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'Data do pagamento deve estar no formato AAAA-MM-DD')
    .optional(),
  create_cash_transaction: z.boolean().default(true),
});
