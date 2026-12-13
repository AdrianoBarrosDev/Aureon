import { z } from 'zod';

const categorySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category_type: z.enum(['income', 'expense']),
  color: z.string().nullable().optional().default(null),
  is_default: z.number().int().min(0).max(1).optional().default(0),
  fallback_key: z.enum(['income_other', 'expense_other']).nullable().optional().default(null),
  created_at: z.string().min(1),
});

const creditCardSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  brand: z.enum(['visa', 'mastercard', 'elo', 'amex', 'other', 'vr']),
  last_four: z.string().min(1),
  limit_cents: z.number().int().positive(),
  initial_balance_cents: z.number().int().min(0).optional().default(0),
  closing_day: z.number().int().min(1).max(31).nullable().optional().default(null),
  due_day: z.number().int().min(1).max(31).nullable().optional().default(null),
  recharge_day: z.number().int().min(1).max(31).nullable().optional().default(null),
  color: z.string().nullable().optional().default('#133C2E'),
  created_at: z.string().min(1),
  updated_at: z.string().min(1),
});

const creditCardInvoiceSchema = z.object({
  id: z.string().min(1),
  credit_card_id: z.string().min(1),
  competence_month: z.string().min(1),
  closing_date: z.string().min(1),
  due_date: z.string().min(1),
  status: z.enum(['open', 'paid']),
  paid_at: z.string().nullable().optional().default(null),
  paid_amount_cents: z.number().int().nullable().optional().default(null),
  created_at: z.string().min(1),
  updated_at: z.string().min(1),
});

const recurringRuleSchema = z.object({
  id: z.string().min(1),
  kind: z.enum(['income', 'expense']),
  description: z.string().min(1),
  amount_cents: z.number().int().positive(),
  category_id: z.string().min(1),
  notes: z.string().nullable().optional().default(null),
  frequency: z.enum(['monthly', 'yearly']),
  day_of_month: z.number().int().min(1).max(31),
  start_date: z.string().min(1),
  end_date: z.string().nullable().optional().default(null),
  is_active: z.number().int().min(0).max(1).optional().default(1),
  credit_card_id: z.string().nullable().optional().default(null),
  created_at: z.string().min(1),
  updated_at: z.string().min(1),
});

const recurringExclusionSchema = z.object({
  rule_id: z.string().min(1),
  occurrence_month: z.string().min(1),
});

const incomeSchema = z.object({
  id: z.string().min(1),
  category_id: z.string().min(1),
  description: z.string().min(1),
  amount_cents: z.number().int().positive(),
  received_date: z.string().min(1),
  recurrence: z.enum(['none', 'monthly', 'yearly']).nullable().optional().default('none'),
  recurrence_rule_id: z.string().nullable().optional().default(null),
  occurrence_month: z.string().nullable().optional().default(null),
  credit_card_id: z.string().nullable().optional().default(null),
  notes: z.string().nullable().optional().default(null),
  created_at: z.string().min(1),
  updated_at: z.string().min(1),
});

const expenseSchema = z.object({
  id: z.string().min(1),
  category_id: z.string().min(1),
  description: z.string().min(1),
  amount_cents: z.number().int().positive(),
  expense_date: z.string().min(1),
  due_date: z.string().nullable().optional().default(null),
  payment_status: z.enum(['pending', 'paid']),
  recurrence: z.enum(['none', 'monthly', 'yearly']).nullable().optional().default('none'),
  recurrence_rule_id: z.string().nullable().optional().default(null),
  occurrence_month: z.string().nullable().optional().default(null),
  credit_card_id: z.string().nullable().optional().default(null),
  invoice_month: z.string().nullable().optional().default(null),
  installment_group_id: z.string().nullable().optional().default(null),
  installment_number: z.number().int().positive().nullable().optional().default(null),
  installment_total: z.number().int().positive().nullable().optional().default(null),
  notes: z.string().nullable().optional().default(null),
  created_at: z.string().min(1),
  updated_at: z.string().min(1),
});

const cashTransactionSchema = z.object({
  id: z.string().min(1),
  transaction_type: z.enum(['inflow', 'outflow', 'investment_deposit', 'investment_withdrawal']),
  amount_cents: z.number().int().positive(),
  transaction_date: z.string().min(1),
  description: z.string().min(1),
  reference_type: z
    .enum(['income', 'expense', 'investment', 'dividend', 'manual'])
    .nullable()
    .optional()
    .default(null),
  reference_id: z.string().nullable().optional().default(null),
  created_at: z.string().min(1),
});

const assetSchema = z.object({
  id: z.string().min(1),
  ticker: z.string().min(1),
  name: z.string().min(1),
  asset_type: z.enum(['stock', 'fii', 'etf', 'bdr', 'fixed_income', 'other']),
  description: z.string().nullable().optional().default(null),
  created_at: z.string().min(1),
  updated_at: z.string().min(1),
});

const assetPriceSchema = z.object({
  id: z.string().min(1),
  asset_id: z.string().min(1),
  price_cents: z.number().int().positive(),
  reference_date: z.string().min(1),
  source: z.enum(['manual', 'external_api']),
  created_at: z.string().min(1),
});

const investmentTransactionSchema = z.object({
  id: z.string().min(1),
  asset_id: z.string().min(1),
  transaction_type: z.enum(['buy', 'sell']),
  quantity: z.number().positive(),
  unit_price_cents: z.number().int().positive(),
  fees_cents: z.number().int().min(0),
  transaction_date: z.string().min(1),
  notes: z.string().nullable().optional().default(null),
  created_at: z.string().min(1),
  updated_at: z.string().min(1),
});

const investmentPositionSchema = z.object({
  id: z.string().min(1),
  asset_id: z.string().min(1),
  quantity: z.number().min(0),
  average_price_cents: z.number().min(0),
  total_cost_cents: z.number().int(),
  realized_pnl_cents: z.number().int(),
  updated_at: z.string().min(1),
});

const dividendSchema = z.object({
  id: z.string().min(1),
  asset_id: z.string().min(1),
  event_type: z.enum(['dividend', 'jcp', 'fii_yield', 'amortization', 'other']),
  amount_per_unit_cents: z.number().positive(),
  quantity_reference: z.number().positive(),
  total_amount_cents: z.number().int().positive(),
  announcement_date: z.string().nullable().optional().default(null),
  com_date: z.string().min(1),
  ex_date: z.string().nullable().optional().default(null),
  payment_date: z.string().min(1),
  payment_status: z.enum(['announced', 'pending', 'paid', 'cancelled']),
  notes: z.string().nullable().optional().default(null),
  created_at: z.string().min(1),
  updated_at: z.string().min(1),
});

const fixedIncomeInvestmentSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  institution: z.string().nullable().optional().default(null),
  product_type: z.enum(['cdb', 'lci_lca', 'tesouro', 'other']),
  indexer: z.enum(['cdi', 'selic', 'ipca', 'prefixado']),
  rate_value: z.number().positive(),
  principal_cents: z.number().int().positive(),
  application_date: z.string().min(1),
  maturity_date: z.string().nullable().optional().default(null),
  notes: z.string().nullable().optional().default(null),
  status: z.enum(['active', 'redeemed']).optional().default('active'),
  created_at: z.string().min(1),
  updated_at: z.string().min(1),
});

const patrimonialSnapshotSchema = z.object({
  id: z.string().min(1),
  reference_date: z.string().min(1),
  cash_balance_cents: z.number().int(),
  investment_value_cents: z.number().int(),
  total_patrimony_cents: z.number().int(),
  total_invested_cents: z.number().int(),
  unrealized_pnl_cents: z.number().int(),
  created_at: z.string().min(1),
  updated_at: z.string().min(1),
});

export const jsonExportSchema = z.object({
  version: z.enum(['1.0', '2.0']),
  exportDate: z.string().min(1),
  appVersion: z.string().min(1),
  data: z.object({
    categories: z.array(categorySchema),
    creditCards: z.array(creditCardSchema).optional().default([]),
    creditCardInvoices: z.array(creditCardInvoiceSchema).optional().default([]),
    recurringRules: z.array(recurringRuleSchema).optional().default([]),
    recurringExclusions: z.array(recurringExclusionSchema).optional().default([]),
    incomes: z.array(incomeSchema),
    expenses: z.array(expenseSchema),
    cashTransactions: z.array(cashTransactionSchema),
    assets: z.array(assetSchema),
    assetPrices: z.array(assetPriceSchema),
    investmentTransactions: z.array(investmentTransactionSchema),
    investmentPositions: z.array(investmentPositionSchema).optional().default([]),
    dividends: z.array(dividendSchema),
    fixedIncomeInvestments: z.array(fixedIncomeInvestmentSchema).optional().default([]),
    patrimonialSnapshots: z.array(patrimonialSnapshotSchema).optional().default([]),
    userSettings: z.record(z.string()).optional().default({}),
    settings: z.record(z.unknown()).optional().default({}),
  }),
});

export const restoreRequestSchema = z.object({
  filename: z.string().trim().min(1),
  confirm: z.literal(true, {
    errorMap: () => ({ message: 'Confirmação explícita (confirm: true) é obrigatória para restaurar.' }),
  }),
});

export const backupFilenameParamSchema = z.object({
  filename: z.string().trim().min(1),
});

export type JsonExportPayload = z.infer<typeof jsonExportSchema>;
export type RestoreRequestInput = z.infer<typeof restoreRequestSchema>;
