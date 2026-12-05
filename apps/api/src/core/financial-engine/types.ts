/**
 * Tipos do Financial Engine (cálculos determinísticos com decimal.js)
 */

export interface CashFlowAmountItem {
  amount_cents: number;
}

export interface MonthlySummaryPeriod {
  year: number;
  month: number; // 1-12
}

export interface IncomeCalculationInput {
  amount_cents: number;
  received_date: string;
}

export interface ExpenseCalculationInput {
  amount_cents: number;
  expense_date: string;
  payment_status: 'pending' | 'paid';
}

export interface AvailableCashResult {
  total_incomes_cents: number;
  total_expenses_paid_cents: number;
  total_deposits_cents: number;
  total_withdrawals_cents: number;
  available_cash_cents: number;
}

export interface MonthlySummaryResult {
  period: MonthlySummaryPeriod;
  total_incomes_cents: number;
  total_expenses_paid_cents: number;
  total_expenses_pending_cents: number;
  monthly_balance_cents: number;
}

export type InvestmentTransactionType = 'buy' | 'sell';

export interface InvestmentTransactionInput {
  id?: string;
  transaction_type: InvestmentTransactionType;
  quantity: number;
  unit_price_cents: number;
  fees_cents: number;
  transaction_date: string;
  created_at?: string;
}

export interface PositionCalculationResult {
  quantity: number;
  average_price_cents: number;
  total_cost_cents: number;
  realized_pnl_cents: number;
  total_bought_cents: number;
  total_sold_cents: number;
}

export interface RealizedPnlInput {
  quantity: number;
  sell_unit_price_cents: number;
  sell_fees_cents: number;
  average_price_cents: number;
}

export interface RealizedPnlResult {
  proceeds_cents: number;
  cost_basis_cents: number;
  realized_pnl_cents: number;
}

export interface UnrealizedPnlInput {
  quantity: number;
  average_price_cents: number;
  current_price_cents: number;
}

export interface UnrealizedPnlResult {
  market_value_cents: number;
  cost_basis_cents: number;
  unrealized_pnl_cents: number;
  unrealized_pnl_percent: number;
}

export interface PortfolioPositionMetricInput {
  quantity: number;
  average_price_cents: number;
  current_price_cents: number | null;
  realized_pnl_cents?: number;
}

export interface PortfolioMetricsResult {
  total_market_value_cents: number;
  total_cost_basis_cents: number;
  total_unrealized_pnl_cents: number;
  total_unrealized_pnl_percent: number;
  total_realized_pnl_cents: number;
  total_pnl_cents: number;
}

export type DividendEventType = 'dividend' | 'jcp' | 'fii_yield' | 'amortization' | 'other';

export type DividendPaymentStatus = 'announced' | 'pending' | 'paid' | 'cancelled';

export interface DividendCalculationInput {
  total_amount_cents: number;
  payment_date: string;
  payment_status: DividendPaymentStatus;
}

export interface MonthlyPassiveIncomeItem {
  month: number; // 1-12
  received_cents: number;
  projected_cents: number;
}

export interface PassiveIncomeAggregationResult {
  year: number;
  total_received_year_cents: number;
  total_received_month_cents: number;
  monthly_average_cents: number;
  projected_30_days_cents: number;
  projected_60_days_cents: number;
  total_projected_cents: number;
  monthly_breakdown: MonthlyPassiveIncomeItem[];
}

export interface ConsolidatedPatrimonyResult {
  cash_balance_cents: number;
  investment_value_cents: number;
  total_patrimony_cents: number;
}

export interface PatrimonyGrowthInput {
  initial_patrimony_cents: number;
  final_patrimony_cents: number;
  net_contributions_cents: number;
}

export interface PatrimonyGrowthResult {
  initial_patrimony_cents: number;
  final_patrimony_cents: number;
  total_growth_cents: number;
  net_contributions_cents: number;
  period_return_cents: number;
  period_return_percent: number;
}

export interface ExternalCashFlowItem {
  transaction_type: 'inflow' | 'outflow' | 'investment_deposit' | 'investment_withdrawal';
  amount_cents: number;
  reference_type?: string | null;
}


