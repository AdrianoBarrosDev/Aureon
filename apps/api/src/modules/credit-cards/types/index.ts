import type { Expense } from '../../finance/types/index.js';

export type CreditCardBrand = 'visa' | 'mastercard' | 'elo' | 'amex' | 'other' | 'vr';

export type InvoiceStatus = 'open' | 'paid';

export type InvoiceAlertStatus = 'paid' | 'overdue' | 'due_soon' | 'open';

export interface CreditCard {
  id: string;
  user_id?: string | null;
  name: string;
  brand: CreditCardBrand;
  last_four: string;
  limit_cents: number;
  initial_balance_cents: number;
  closing_day: number | null;
  due_day: number | null;
  recharge_day: number | null;
  color: string;
  created_at: string;
  updated_at: string;
}

export interface CreditCardInvoice {
  id: string;
  user_id?: string | null;
  credit_card_id: string;
  competence_month: string; // YYYY-MM
  closing_date: string; // YYYY-MM-DD
  due_date: string; // YYYY-MM-DD
  status: InvoiceStatus;
  paid_at: string | null;
  paid_amount_cents: number | null;
  created_at: string;
  updated_at: string;
}

export interface InvoiceSummary {
  competence_month: string;
  closing_date: string;
  due_date: string;
  status: InvoiceStatus;
  alert_status: InvoiceAlertStatus;
  days_until_due: number;
  total_cents: number;
  paid_at: string | null;
  paid_amount_cents: number | null;
}

export interface CreditCardWithSummary extends CreditCard {
  current_invoice: InvoiceSummary;
  used_limit_cents: number;
  available_limit_cents: number;
}

export interface CreditCardListResponse {
  cards: CreditCardWithSummary[];
  open_invoices_total_cents: number;
}

export interface CreditCardInvoiceDetails {
  card: CreditCard;
  invoice: InvoiceSummary;
  expenses: Expense[];
  used_limit_cents: number;
  available_limit_cents: number;
}

export interface CreditCardAlert {
  credit_card_id: string;
  card_name: string;
  card_brand: CreditCardBrand;
  last_four: string;
  competence_month: string;
  closing_date: string;
  due_date: string;
  total_cents: number;
  alert_status: Exclude<InvoiceAlertStatus, 'paid' | 'open'>;
  days_until_due: number;
}

export type CreditCardAnalyticsMode = 'month' | 'year';

export interface CreditCardAnalyticsFilter {
  mode: CreditCardAnalyticsMode;
  year: number;
  month?: number;
}

export interface MonthlyCategoryBreakdown {
  category_id: string;
  category_name: string;
  category_color: string | null;
  total_cents: number;
}

export interface MonthlySpendingPoint {
  month: string;
  total_cents: number;
  by_category: MonthlyCategoryBreakdown[];
}

export interface CategorySpendingPoint {
  category_id: string;
  category_name: string;
  category_color: string | null;
  total_cents: number;
  percentage: number;
}

export interface CreditCardAnalytics {
  mode: CreditCardAnalyticsMode;
  year: number;
  month?: number;
  monthly_spending: MonthlySpendingPoint[];
  category_spending: CategorySpendingPoint[];
}
