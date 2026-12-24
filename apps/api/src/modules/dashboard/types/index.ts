import type { OpenInvoiceCardBreakdown } from '../../finance/services/finance.service.js';

export interface PatrimonialSnapshot {
  id: string;
  user_id?: string | null;
  reference_date: string;
  cash_balance_cents: number;
  investment_value_cents: number;
  total_patrimony_cents: number;
  total_invested_cents: number;
  unrealized_pnl_cents: number;
  created_at: string;
  updated_at: string;
}

export type DashboardPeriod = '30d' | '3m' | '6m' | '12m' | 'current_year' | 'all';

export interface DashboardAllocationItem {
  category: 'cash' | 'stock' | 'fii' | 'etf' | 'fixed_income' | 'crypto' | 'bdr' | 'other';
  label: string;
  value_cents: number;
  percentage: number;
}

export interface DashboardTopAssetItem {
  asset_id: string;
  ticker: string;
  name: string;
  asset_type: string;
  quantity: number;
  current_price_cents: number | null;
  market_value_cents: number;
  unrealized_pnl_cents: number;
  unrealized_pnl_percent: number;
  allocation_percent: number;
}

export interface DashboardSummaryResponse {
  reference_date: string;
  patrimony: {
    total_patrimony_cents: number;
    cash_balance_cents: number;
    investment_value_cents: number;
    total_invested_cents: number;
    unrealized_pnl_cents: number;
    unrealized_pnl_percent: number;
    realized_pnl_cents: number;
    total_pnl_cents: number;
  };
  monthly_operational: {
    year: number;
    month: number;
    total_incomes_cents: number;
    total_expenses_paid_cents: number;
    total_expenses_pending_cents: number;
    monthly_balance_cents: number;
    open_invoices_total_cents: number;
    open_invoices_breakdown: OpenInvoiceCardBreakdown[];
    monthly_account_expenses_cents: number;
    monthly_card_expenses_cents: number;
  };
  dividends: {
    received_month_cents: number;
    received_year_cents: number;
    projected_30_days_cents: number;
    total_projected_cents: number;
  };
  allocation: DashboardAllocationItem[];
  top_assets: DashboardTopAssetItem[];
  portfolio_assets_count: number;
}

export interface DashboardEvolutionPoint {
  reference_date: string;
  label: string;
  cash_balance_cents: number;
  investment_value_cents: number;
  total_patrimony_cents: number;
  total_invested_cents: number;
  unrealized_pnl_cents: number;
  cumulative_contributions_cents: number;
}

export interface DashboardEvolutionResponse {
  period: DashboardPeriod;
  start_date: string;
  end_date: string;
  points: DashboardEvolutionPoint[];
  period_growth: {
    initial_patrimony_cents: number;
    final_patrimony_cents: number;
    total_growth_cents: number;
    net_contributions_cents: number;
    period_return_cents: number;
    period_return_percent: number;
  };
}

export interface UpcomingDividendEvent {
  id: string;
  kind: 'dividend';
  ticker: string;
  asset_name: string;
  event_type: string;
  amount_cents: number;
  due_date: string;
  days_remaining: number;
  payment_status: string;
}

export interface UpcomingExpenseEvent {
  id: string;
  kind: 'expense';
  description: string;
  category_name: string;
  amount_cents: number;
  due_date: string;
  days_remaining: number;
  payment_status: string;
}

export type DashboardUpcomingEvent = UpcomingDividendEvent | UpcomingExpenseEvent;

export interface DashboardEventsResponse {
  reference_date: string;
  window_end_date: string;
  upcoming_dividends: UpcomingDividendEvent[];
  upcoming_expenses: UpcomingExpenseEvent[];
  events: DashboardUpcomingEvent[];
}
