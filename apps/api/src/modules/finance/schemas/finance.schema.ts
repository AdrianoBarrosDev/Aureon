import { z } from 'zod';

// Regex para validação de datas no formato ISO YYYY-MM-DD
const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

// Schema para Categorias Financeiras
export const createCategorySchema = z.object({
  name: z.string().trim().min(1, 'Nome da categoria é obrigatório'),
  category_type: z.enum(['income', 'expense'], {
    errorMap: () => ({ message: "Tipo deve ser 'income' ou 'expense'" }),
  }),
  color: z
    .string()
    .trim()
    .regex(
      /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/,
      'Cor deve estar no formato hexadecimal (#RGB ou #RRGGBB)',
    )
    .optional()
    .nullable(),
});

export const updateCategorySchema = createCategorySchema.partial();

// Schema para Rendimentos (Income)
export const createIncomeSchema = z.object({
  category_id: z.string().trim().min(1, 'ID da categoria é obrigatório'),
  description: z.string().trim().min(1, 'Descrição é obrigatória'),
  amount_cents: z
    .number()
    .int('Valor deve ser um número inteiro em centavos')
    .positive('Valor deve ser maior que zero'),
  received_date: z.string().regex(ISO_DATE_REGEX, 'Data recebida deve estar no formato AAAA-MM-DD'),
  recurrence: z.enum(['none', 'monthly', 'yearly']).default('none'),
  notes: z.string().trim().optional().nullable(),
});

export const updateIncomeSchema = createIncomeSchema.partial();

// Schema para Despesas (Expenses)
export const createExpenseSchema = z.object({
  category_id: z.string().trim().min(1, 'ID da categoria é obrigatório'),
  description: z.string().trim().min(1, 'Descrição é obrigatória'),
  amount_cents: z
    .number()
    .int('Valor deve ser um número inteiro em centavos')
    .positive('Valor deve ser maior que zero'),
  expense_date: z
    .string()
    .regex(ISO_DATE_REGEX, 'Data da despesa deve estar no formato AAAA-MM-DD'),
  due_date: z
    .string()
    .regex(ISO_DATE_REGEX, 'Data de vencimento deve estar no formato AAAA-MM-DD')
    .optional()
    .nullable(),
  payment_status: z.enum(['pending', 'paid']).default('paid'),
  recurrence: z.enum(['none', 'monthly', 'yearly']).default('none'),
  notes: z.string().trim().optional().nullable(),
  credit_card_id: z.string().trim().min(1).optional().nullable(),
  invoice_month: z
    .string()
    .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mês da fatura deve estar no formato AAAA-MM')
    .optional()
    .nullable(),
  installments: z.number().int().min(1).max(24).optional(),
});

export const updateExpenseSchema = createExpenseSchema.partial();

// Schema para Filtro de Período e Categoria
export const financeFilterQuerySchema = z
  .object({
    startDate: z
      .string()
      .regex(ISO_DATE_REGEX, 'startDate deve estar no formato AAAA-MM-DD')
      .optional(),
    endDate: z
      .string()
      .regex(ISO_DATE_REGEX, 'endDate deve estar no formato AAAA-MM-DD')
      .optional(),
    categoryId: z.string().trim().min(1).optional(),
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

// Schema para Movimentações de Caixa (Cash Transactions)
export const createCashTransactionSchema = z.object({
  transaction_type: z.enum(['inflow', 'outflow', 'investment_deposit', 'investment_withdrawal']),
  amount_cents: z.number().int().positive('Valor deve ser maior que zero'),
  transaction_date: z
    .string()
    .regex(ISO_DATE_REGEX, 'transaction_date deve estar no formato AAAA-MM-DD'),
  description: z.string().trim().min(1, 'Descrição é obrigatória'),
  reference_type: z
    .enum(['income', 'expense', 'investment', 'dividend', 'manual'])
    .optional()
    .nullable(),
  reference_id: z.string().trim().optional().nullable(),
});
