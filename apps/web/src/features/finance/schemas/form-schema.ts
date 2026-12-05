import { z } from 'zod';

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Converte string mascarada BRL (ex: "R$ 1.234,56" ou "1234,56") para centavos inteiros.
 */
export function parseBrlToCents(raw: string): number {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return 0;
  return Number.parseInt(digits, 10);
}

/**
 * Formata centavos inteiros como máscara BRL para exibição em inputs ("R$ 1.234,56").
 */
export function formatCentsToBrlInput(cents: number): string {
  const value = (cents / 100).toFixed(2).replace('.', ',');
  const [intPart, decPart] = value.split(',');
  const formattedInt = (intPart ?? '0').replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `R$ ${formattedInt},${decPart ?? '00'}`;
}

export const incomeFormSchema = z.object({
  category_id: z.string().min(1, 'Selecione uma categoria'),
  description: z.string().trim().min(1, 'Descrição é obrigatória'),
  amount_display: z
    .string()
    .min(1, 'Valor é obrigatório')
    .refine((val) => parseBrlToCents(val) > 0, 'Valor deve ser maior que zero'),
  received_date: z.string().regex(ISO_DATE_REGEX, 'Data inválida (AAAA-MM-DD)'),
  recurrence: z.enum(['none', 'monthly', 'yearly']),
  notes: z.string().optional(),
});

export type IncomeFormValues = z.infer<typeof incomeFormSchema>;

export const expenseFormSchema = z
  .object({
    category_id: z.string().min(1, 'Selecione uma categoria'),
    description: z.string().trim().min(1, 'Descrição é obrigatória'),
    amount_display: z
      .string()
      .min(1, 'Valor é obrigatório')
      .refine((val) => parseBrlToCents(val) > 0, 'Valor deve ser maior que zero'),
    expense_date: z.string().regex(ISO_DATE_REGEX, 'Data inválida (AAAA-MM-DD)'),
    payment_status: z.enum(['paid', 'pending']),
    due_date: z.string().optional(),
    recurrence: z.enum(['none', 'monthly', 'yearly']),
    notes: z.string().optional(),
    credit_card_id: z.string().optional(),
    installments: z.coerce.number().int().min(1).max(24).optional(),
  })
  .refine(
    (data) => {
      if (data.payment_status === 'pending' && data.due_date) {
        return ISO_DATE_REGEX.test(data.due_date);
      }
      return true;
    },
    {
      message: 'Data de vencimento inválida (AAAA-MM-DD)',
      path: ['due_date'],
    },
  );

export type ExpenseFormValues = z.infer<typeof expenseFormSchema>;
