/**
 * Tipos e interfaces do módulo de Finanças Pessoais
 */

export type CategoryType = 'income' | 'expense';

export type RecurrenceType = 'none' | 'monthly' | 'yearly';

export type PaymentStatus = 'pending' | 'paid';

export type CashTransactionType =
  'inflow' | 'outflow' | 'investment_deposit' | 'investment_withdrawal';

export type ReferenceType = 'income' | 'expense' | 'investment' | 'dividend' | 'manual';

export type FallbackCategoryKey = 'income_other' | 'expense_other';

export interface FinancialCategory {
  id: string;
  user_id?: string | null;
  name: string;
  category_type: CategoryType;
  color: string | null;
  is_default?: number;
  fallback_key?: FallbackCategoryKey | null;
  is_protected?: boolean;
  created_at: string;
}

export type DeleteRecurrenceScope = 'single' | 'future' | 'all';

export interface RecurringRule {
  id: string;
  user_id?: string | null;
  kind: CategoryType;
  description: string;
  amount_cents: number;
  category_id: string;
  notes: string | null;
  frequency: 'monthly' | 'yearly';
  day_of_month: number;
  start_date: string;
  end_date: string | null;
  is_active: number;
  credit_card_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface Income {
  id: string;
  user_id?: string | null;
  category_id: string;
  description: string;
  amount_cents: number;
  received_date: string;
  recurrence: RecurrenceType;
  recurrence_rule_id: string | null;
  occurrence_month: string | null;
  credit_card_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Expense {
  id: string;
  user_id?: string | null;
  category_id: string;
  description: string;
  amount_cents: number;
  expense_date: string;
  due_date: string | null;
  payment_status: PaymentStatus;
  recurrence: RecurrenceType;
  recurrence_rule_id: string | null;
  occurrence_month: string | null;
  notes: string | null;
  credit_card_id: string | null;
  invoice_month: string | null;
  installment_group_id: string | null;
  installment_number: number | null;
  installment_total: number | null;
  created_at: string;
  updated_at: string;
}

export interface CashTransaction {
  id: string;
  user_id?: string | null;
  transaction_type: CashTransactionType;
  amount_cents: number;
  transaction_date: string;
  description: string;
  reference_type: ReferenceType | null;
  reference_id: string | null;
  created_at: string;
}

export interface FinanceFilterQuery {
  startDate?: string;
  endDate?: string;
  categoryId?: string;
}
