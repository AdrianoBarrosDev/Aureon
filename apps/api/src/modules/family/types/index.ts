import type {
  AvailableCashResult,
  MonthlySummaryResult,
  PassiveIncomeAggregationResult,
} from '../../../core/financial-engine/types.js';
import type {
  CreditCard,
  CreditCardAlert,
  CreditCardAnalytics,
  CreditCardBrand,
  CreditCardWithSummary,
  InvoiceSummary,
} from '../../credit-cards/types/index.js';
import type {
  DashboardAllocationItem,
  DashboardEvolutionResponse,
  DashboardPeriod,
  DashboardTopAssetItem,
  UpcomingDividendEvent,
  UpcomingExpenseEvent,
} from '../../dashboard/types/index.js';
import type { DividendWithAsset } from '../../dividends/types/index.js';
import type {
  ExpenseAnalyticsResponse,
  MonthlyChartPoint,
  OpenInvoiceCardBreakdown,
} from '../../finance/services/finance.service.js';
import type { Expense, Income } from '../../finance/types/index.js';
import type { FixedIncomeItemView } from '../../investments/services/fixed-income.service.js';
import type { AssetType, PortfolioItem, PortfolioSummary } from '../../investments/types/index.js';

export type FamilyRole = 'responsible' | 'member';
export type FamilyInviteStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';

export interface FamilySummaryDTO {
  id: string;
  name: string;
  created_by_user_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface FamilyMemberBasicDTO {
  id: string;
  name: string;
  username: string;
  role: FamilyRole;
}

export interface FamilyMemberDTO {
  id: string;
  family_id: string;
  user_id: string;
  role: FamilyRole;
  name: string;
  username: string;
  email: string | null;
  is_active: boolean;
  added_by_user_id: string | null;
  joined_at: string;
  updated_at: string;
}

export interface FamilyUserRefDTO {
  id: string;
  name: string;
  username: string;
  email?: string | null;
}

export interface FamilyInviteSentDTO {
  id: string;
  family_id: string;
  role: FamilyRole;
  status: FamilyInviteStatus;
  expires_at: string;
  created_at: string;
  invited_user: {
    id: string;
    name: string;
    username: string;
    email: string | null;
  };
  invited_by: {
    id: string;
    name: string;
    username: string;
  } | null;
}

export interface FamilyInviteReceivedDTO {
  id: string;
  family_id: string;
  family_name: string;
  role: FamilyRole;
  status: FamilyInviteStatus;
  expires_at: string;
  created_at: string;
  invited_by: {
    id: string;
    name: string;
    username: string;
  } | null;
}

export interface FamilyStateDTO {
  family: FamilySummaryDTO | null;
  myRole: FamilyRole | null;
  members: FamilyMemberDTO[];
  pendingInvitesSent: FamilyInviteSentDTO[];
  pendingInvitesReceived: FamilyInviteReceivedDTO[];
}

export interface LeaveFamilyResultDTO {
  left: boolean;
  familyDissolved: boolean;
}

export interface FamilyOpenInvoiceCardBreakdown extends OpenInvoiceCardBreakdown {
  member: FamilyMemberBasicDTO;
}

export interface FamilyMemberFinanceBreakdown {
  member: FamilyMemberBasicDTO;
  total_incomes_cents: number;
  total_expenses_paid_cents: number;
  total_expenses_pending_cents: number;
  account_expenses_cents: number;
  card_expenses_cents: number;
  total_expenses_cents: number;
  available_cash_cents: number;
  open_invoices_total_cents: number;
}

export interface FamilyFinanceSummaryResponse {
  available_cash: AvailableCashResult;
  monthly_summary: MonthlySummaryResult;
  last_6_months: MonthlyChartPoint[];
  open_invoices_total_cents: number;
  open_invoices_breakdown: FamilyOpenInvoiceCardBreakdown[];
  monthly_account_expenses_cents: number;
  monthly_card_expenses_cents: number;
  spending_by_member: FamilyMemberFinanceBreakdown[];
}

export interface FamilyExpenseItem extends Expense {
  member: FamilyMemberBasicDTO;
  category_name: string;
  category_color: string | null;
  credit_card_name: string | null;
  credit_card_last_four: string | null;
  credit_card_brand: CreditCardBrand | null;
}

export interface FamilyIncomeItem extends Income {
  member: FamilyMemberBasicDTO;
  category_name: string;
  category_color: string | null;
  credit_card_name: string | null;
}

export interface FamilyMemberSpendingPoint {
  member: FamilyMemberBasicDTO;
  total_cents: number;
  account_cents: number;
  card_cents: number;
  percentage: number;
}

export interface FamilyFinanceAnalyticsResponse extends ExpenseAnalyticsResponse {
  member_spending: FamilyMemberSpendingPoint[];
}

export interface FamilyCreditCardWithSummary extends CreditCardWithSummary {
  member: FamilyMemberBasicDTO;
}

export interface FamilyCreditCardAlert extends CreditCardAlert {
  member: FamilyMemberBasicDTO;
}

export interface FamilyCreditCardListResponse {
  cards: FamilyCreditCardWithSummary[];
  open_invoices_total_cents: number;
  alerts: FamilyCreditCardAlert[];
}

export interface FamilyCreditCardInvoiceDetails {
  card: CreditCard;
  member: FamilyMemberBasicDTO;
  invoice: InvoiceSummary;
  expenses: FamilyExpenseItem[];
  used_limit_cents: number;
  available_limit_cents: number;
}

export interface FamilyCreditCardAnalyticsResponse extends CreditCardAnalytics {
  member: FamilyMemberBasicDTO;
}

export interface FamilyMemberPatrimonyBreakdown {
  member: FamilyMemberBasicDTO;
  total_patrimony_cents: number;
  cash_balance_cents: number;
  variable_income_cents: number;
  fixed_income_cents: number;
  investment_value_cents: number;
  monthly_incomes_cents: number;
  monthly_expenses_paid_cents: number;
  monthly_account_expenses_cents: number;
  monthly_card_expenses_cents: number;
  monthly_total_expenses_cents: number;
  open_invoices_total_cents: number;
  dividends_month_cents: number;
  patrimony_share_percent: number;
}

export interface FamilyDashboardSummaryResponse {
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
    open_invoices_breakdown: FamilyOpenInvoiceCardBreakdown[];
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
  members_breakdown: FamilyMemberPatrimonyBreakdown[];
}

export type FamilyDashboardEvolutionResponse = DashboardEvolutionResponse;
export type FamilyDashboardPeriod = DashboardPeriod;

export interface FamilyUpcomingDividendEvent extends UpcomingDividendEvent {
  member: FamilyMemberBasicDTO;
}

export interface FamilyUpcomingExpenseEvent extends UpcomingExpenseEvent {
  member: FamilyMemberBasicDTO;
}

export type FamilyDashboardUpcomingEvent = FamilyUpcomingDividendEvent | FamilyUpcomingExpenseEvent;

export interface FamilyDashboardEventsResponse {
  reference_date: string;
  window_end_date: string;
  upcoming_dividends: FamilyUpcomingDividendEvent[];
  upcoming_expenses: FamilyUpcomingExpenseEvent[];
  events: FamilyDashboardUpcomingEvent[];
}

export interface FamilyPortfolioItemByMember extends PortfolioItem {
  member: FamilyMemberBasicDTO;
}

export interface FamilyConsolidatedTickerHolder {
  member: FamilyMemberBasicDTO;
  quantity: number;
  market_value_cents: number;
  average_price_cents: number;
}

export interface FamilyConsolidatedTickerPosition {
  ticker: string;
  name: string;
  asset_type: AssetType;
  quantity: number;
  average_price_cents: number;
  total_cost_cents: number;
  current_price_cents: number | null;
  price_reference_date: string | null;
  market_value_cents: number;
  unrealized_pnl_cents: number;
  unrealized_pnl_percent: number;
  realized_pnl_cents: number;
  allocation_percent: number;
  holders: FamilyConsolidatedTickerHolder[];
}

export interface FamilyPortfolioResponse {
  summary: PortfolioSummary;
  positions_by_member: FamilyPortfolioItemByMember[];
  consolidated_by_ticker: FamilyConsolidatedTickerPosition[];
}

export interface FamilyFixedIncomeItem extends FixedIncomeItemView {
  member: FamilyMemberBasicDTO;
  cdi_annual_rate_used: number;
}

export interface FamilyFixedIncomeResponse {
  items: FamilyFixedIncomeItem[];
  summary: {
    total_principal_cents: number;
    total_current_value_cents: number;
    total_yield_cents: number;
    count: number;
  };
}

export interface FamilyDividendItem extends DividendWithAsset {
  member: FamilyMemberBasicDTO;
}

export interface FamilyDividendsResponse {
  year: number;
  upcoming: FamilyDividendItem[];
  history: FamilyDividendItem[];
  metrics: PassiveIncomeAggregationResult;
}
