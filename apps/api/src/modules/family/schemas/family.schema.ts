import { z } from 'zod';

const familyNameSchema = z
  .string()
  .trim()
  .min(2, 'O nome da família deve ter ao menos 2 caracteres.')
  .max(100, 'O nome da família deve ter no máximo 100 caracteres.');

const familyRoleSchema = z.enum(['responsible', 'member']);

const usernameSchema = z
  .string()
  .trim()
  .min(3, 'O nome de usuário deve ter ao menos 3 caracteres.')
  .max(32, 'O nome de usuário deve ter no máximo 32 caracteres.')
  .regex(
    /^[a-zA-Z0-9._-]+$/,
    'O nome de usuário deve conter apenas letras, números, ponto, traço ou sublinhado.',
  );

const nullableEmailSchema = z.preprocess(
  (value) => {
    if (typeof value === 'string' && value.trim() === '') {
      return null;
    }
    return value;
  },
  z
    .string()
    .trim()
    .email('E-mail inválido.')
    .max(255, 'E-mail muito longo.')
    .transform((v) => v.toLowerCase())
    .nullable()
    .optional(),
);

const newPasswordSchema = z
  .string()
  .min(6, 'A senha deve conter no mínimo 6 caracteres.')
  .max(128, 'A senha deve conter no máximo 128 caracteres.');

export const createFamilySchema = z.object({
  name: familyNameSchema,
});

export const renameFamilySchema = z.object({
  name: familyNameSchema,
});

export const deleteFamilySchema = z.object({
  currentPassword: z.string().min(1, 'Informe sua senha atual para excluir a família.'),
});

export const createInviteSchema = z.object({
  identifier: z.string().trim().min(1, 'Informe o nome de usuário ou e-mail do convidado.'),
  role: familyRoleSchema.default('member'),
});

export const createFamilyMemberAccountSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'O nome deve ter ao menos 2 caracteres.')
    .max(100, 'O nome deve ter no máximo 100 caracteres.'),
  username: usernameSchema,
  email: nullableEmailSchema,
  password: newPasswordSchema,
  familyRole: familyRoleSchema.default('member'),
});

export const updateMemberRoleSchema = z.object({
  role: familyRoleSchema,
});

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;
const yearMonthRegex = /^\d{4}-(0[1-9]|1[0-2])$/;

const optionalMemberIdSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? undefined : value),
  z.string().trim().min(1).optional(),
);

export const familyFinanceSummaryQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  month: z.coerce.number().int().min(1).max(12).optional(),
  memberId: optionalMemberIdSchema,
  referenceDate: z
    .string()
    .regex(isoDateRegex, 'Data de referência inválida (YYYY-MM-DD).')
    .optional(),
});

export const familyExpensesQuerySchema = z.object({
  startDate: z.string().regex(isoDateRegex, 'Data inicial inválida (YYYY-MM-DD).').optional(),
  endDate: z.string().regex(isoDateRegex, 'Data final inválida (YYYY-MM-DD).').optional(),
  memberId: optionalMemberIdSchema,
  paymentStatus: z.enum(['paid', 'pending']).optional(),
  categoryName: z.string().trim().min(1).optional(),
});

export const familyIncomesQuerySchema = z.object({
  startDate: z.string().regex(isoDateRegex, 'Data inicial inválida (YYYY-MM-DD).').optional(),
  endDate: z.string().regex(isoDateRegex, 'Data final inválida (YYYY-MM-DD).').optional(),
  memberId: optionalMemberIdSchema,
});

export const familyFinanceAnalyticsQuerySchema = z.object({
  mode: z.enum(['year', 'month']).default('year'),
  year: z.coerce
    .number()
    .int()
    .min(2000)
    .max(2100)
    .default(() => new Date().getUTCFullYear()),
  month: z.coerce.number().int().min(1).max(12).optional(),
  memberId: optionalMemberIdSchema,
});

export const familyCardsQuerySchema = z.object({
  memberId: optionalMemberIdSchema,
  referenceDate: z
    .string()
    .regex(isoDateRegex, 'Data de referência inválida (YYYY-MM-DD).')
    .optional(),
});

export const familyCardInvoiceMonthSchema = z
  .string()
  .regex(yearMonthRegex, 'Mês da fatura inválido (YYYY-MM).');

export const familyCardAnalyticsQuerySchema = z.object({
  mode: z.enum(['year', 'month']).default('year'),
  year: z.coerce
    .number()
    .int()
    .min(2000)
    .max(2100)
    .default(() => new Date().getUTCFullYear()),
  month: z.coerce.number().int().min(1).max(12).optional(),
});

export const familyDashboardSummaryQuerySchema = z.object({
  memberId: optionalMemberIdSchema,
  referenceDate: z
    .string()
    .regex(isoDateRegex, 'Data de referência inválida (YYYY-MM-DD).')
    .optional(),
});

export const familyDashboardEvolutionQuerySchema = z.object({
  period: z.enum(['30d', '3m', '6m', '12m', 'current_year', 'all']).default('6m'),
  memberId: optionalMemberIdSchema,
  referenceDate: z
    .string()
    .regex(isoDateRegex, 'Data de referência inválida (YYYY-MM-DD).')
    .optional(),
});

export const familyDashboardEventsQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
  memberId: optionalMemberIdSchema,
  referenceDate: z
    .string()
    .regex(isoDateRegex, 'Data de referência inválida (YYYY-MM-DD).')
    .optional(),
});

export const familyInvestmentsQuerySchema = z.object({
  memberId: optionalMemberIdSchema,
  referenceDate: z
    .string()
    .regex(isoDateRegex, 'Data de referência inválida (YYYY-MM-DD).')
    .optional(),
});

export const familyDividendsQuerySchema = z.object({
  year: z.coerce.number().int().min(2000).max(2100).optional(),
  memberId: optionalMemberIdSchema,
  referenceDate: z
    .string()
    .regex(isoDateRegex, 'Data de referência inválida (YYYY-MM-DD).')
    .optional(),
});

export type CreateFamilyInput = z.infer<typeof createFamilySchema>;
export type RenameFamilyInput = z.infer<typeof renameFamilySchema>;
export type DeleteFamilyInput = z.infer<typeof deleteFamilySchema>;
export type CreateInviteInput = z.infer<typeof createInviteSchema>;
export type CreateFamilyMemberAccountInput = z.infer<typeof createFamilyMemberAccountSchema>;
export type UpdateMemberRoleInput = z.infer<typeof updateMemberRoleSchema>;
export type FamilyFinanceSummaryQuery = z.infer<typeof familyFinanceSummaryQuerySchema>;
export type FamilyExpensesQuery = z.infer<typeof familyExpensesQuerySchema>;
export type FamilyIncomesQuery = z.infer<typeof familyIncomesQuerySchema>;
export type FamilyFinanceAnalyticsQuery = z.infer<typeof familyFinanceAnalyticsQuerySchema>;
export type FamilyCardsQuery = z.infer<typeof familyCardsQuerySchema>;
export type FamilyCardAnalyticsQuery = z.infer<typeof familyCardAnalyticsQuerySchema>;
export type FamilyDashboardSummaryQuery = z.infer<typeof familyDashboardSummaryQuerySchema>;
export type FamilyDashboardEvolutionQuery = z.infer<typeof familyDashboardEvolutionQuerySchema>;
export type FamilyDashboardEventsQuery = z.infer<typeof familyDashboardEventsQuerySchema>;
export type FamilyInvestmentsQuery = z.infer<typeof familyInvestmentsQuerySchema>;
export type FamilyDividendsQuery = z.infer<typeof familyDividendsQuerySchema>;
