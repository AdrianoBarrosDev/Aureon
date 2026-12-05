import { z } from 'zod';

const categorySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category_type: z.enum(['income', 'expense']),
  color: z.string().nullable().optional().default(null),
  created_at: z.string().min(1),
});

const incomeSchema = z.object({
  id: z.string().min(1),
  category_id: z.string().min(1),
  description: z.string().min(1),
  amount_cents: z.number().int().positive(),
  received_date: z.string().min(1),
  recurrence: z.enum(['none', 'monthly', 'yearly']).nullable().optional().default('none'),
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
  version: z.literal('1.0'),
  exportDate: z.string().min(1),
  appVersion: z.string().min(1),
  data: z.object({
    categories: z.array(categorySchema),
    incomes: z.array(incomeSchema),
    expenses: z.array(expenseSchema),
    cashTransactions: z.array(cashTransactionSchema),
    assets: z.array(assetSchema),
    assetPrices: z.array(assetPriceSchema),
    investmentTransactions: z.array(investmentTransactionSchema),
    investmentPositions: z.array(investmentPositionSchema).optional().default([]),
    dividends: z.array(dividendSchema),
    patrimonialSnapshots: z.array(patrimonialSnapshotSchema).optional().default([]),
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
