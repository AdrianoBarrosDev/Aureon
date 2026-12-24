export type CategoryType = 'income' | 'expense';
export type RecurrenceType = 'none' | 'monthly' | 'yearly';
export type PaymentStatus = 'pending' | 'paid';
export type DeleteRecurrenceScope = 'single' | 'future' | 'all';

export type FallbackCategoryKey = 'income_other' | 'expense_other';

export interface FinancialCategory {
  id: string;
  name: string;
  category_type: CategoryType;
  color: string | null;
  is_default?: number;
  fallback_key?: FallbackCategoryKey | null;
  is_protected?: boolean;
  created_at: string;
}

export interface CreateCategoryPayload {
  name: string;
  category_type: CategoryType;
  color?: string | null;
}

export interface UpdateCategoryPayload {
  name?: string;
  color?: string | null;
}

export interface DeleteCategoryResult {
  deleted: boolean;
  reassignedCount?: number;
  fallbackCategoryId?: string;
}

export interface Income {
  id: string;
  category_id: string;
  description: string;
  amount_cents: number;
  received_date: string;
  recurrence: RecurrenceType;
  recurrence_rule_id?: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Expense {
  id: string;
  category_id: string;
  description: string;
  amount_cents: number;
  expense_date: string;
  due_date: string | null;
  payment_status: PaymentStatus;
  recurrence: RecurrenceType;
  recurrence_rule_id?: string | null;
  notes: string | null;
  credit_card_id: string | null;
  invoice_month: string | null;
  installment_group_id: string | null;
  installment_number: number | null;
  installment_total: number | null;
  created_at: string;
  updated_at: string;
}

export interface MonthlyChartPoint {
  month: string;
  label: string;
  year: number;
  monthNumber: number;
  total_incomes_cents: number;
  total_expenses_paid_cents: number;
}

export interface OpenInvoiceExpenseItem {
  id: string;
  description: string;
  amount_cents: number;
  expense_date: string;
  invoice_month: string | null;
  installment_number: number | null;
  installment_total: number | null;
}

export interface OpenInvoiceCardBreakdown {
  credit_card_id: string;
  card_name: string;
  last_four: string;
  total_cents: number;
  expenses: OpenInvoiceExpenseItem[];
}

export interface FinanceSummary {
  available_cash: {
    total_incomes_cents: number;
    total_expenses_paid_cents: number;
    total_deposits_cents: number;
    total_withdrawals_cents: number;
    available_cash_cents: number;
  };
  monthly_summary: {
    period: { year: number; month: number };
    total_incomes_cents: number;
    total_expenses_paid_cents: number;
    total_expenses_pending_cents: number;
    monthly_balance_cents: number;
  };
  last_6_months: MonthlyChartPoint[];
  open_invoices_total_cents?: number;
  open_invoices_breakdown?: OpenInvoiceCardBreakdown[];
  monthly_account_expenses_cents?: number;
  monthly_card_expenses_cents?: number;
}

export interface CreateIncomePayload {
  category_id: string;
  description: string;
  amount_cents: number;
  received_date: string;
  recurrence: RecurrenceType;
  notes?: string | null;
}

export type UpdateIncomePayload = Partial<CreateIncomePayload>;

export interface CreateExpensePayload {
  category_id: string;
  description: string;
  amount_cents: number;
  expense_date: string;
  due_date?: string | null;
  payment_status: PaymentStatus;
  recurrence: RecurrenceType;
  notes?: string | null;
  credit_card_id?: string | null;
  installments?: number;
}

export type UpdateExpensePayload = Partial<CreateExpensePayload>;

export interface FinanceListFilters {
  startDate?: string;
  endDate?: string;
  categoryId?: string;
}

export interface UnifiedTransactionItem {
  id: string;
  kind: 'income' | 'expense';
  description: string;
  amount_cents: number;
  date: string;
  category_id: string;
  recurrence: RecurrenceType;
  recurrence_rule_id?: string | null;
  payment_status?: PaymentStatus;
  due_date?: string | null;
  notes: string | null;
  rawIncome?: Income;
  rawExpense?: Expense;
}
