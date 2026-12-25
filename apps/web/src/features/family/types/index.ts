import type {
  CreditCard,
  CreditCardAlert,
  CreditCardAnalytics,
  CreditCardBrand,
  CreditCardWithSummary,
  InvoiceSummary,
} from '../../credit-cards/types';
import type {
  DashboardAllocationItem,
  DashboardEvolutionResponse,
  DashboardPeriod,
  DashboardTopAssetItem,
  UpcomingDividendEvent,
  UpcomingExpenseEvent,
} from '../../dashboard/types';
import type { DividendWithAsset, PassiveIncomeAggregationResult } from '../../dividends/types';
import type {
  Expense,
  FinanceSummary,
  Income,
  MonthlyChartPoint,
  OpenInvoiceCardBreakdown,
} from '../../finance/types';
import type {
  AssetType,
  FixedIncomeItem,
  PortfolioItem,
  PortfolioSummary,
} from '../../investments/types';
import type { SpendingAnalyticsData } from '../../../components/common/SpendingAnalyticsSection';

export type FamilyRole = 'responsible' | 'member';
export type FamilyInviteStatus = 'pending' | 'accepted' | 'declined' | 'cancelled';

export interface FamilySummary {
  id: string;
  name: string;
  created_by_user_id: string | null;
  created_at: string;
  updated_at: string;
}

export interface FamilyMemberBasic {
  id: string;
  name: string;
  username: string;
  role: FamilyRole;
}

export interface FamilyMember {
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

export interface FamilyInviteSent {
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

export interface FamilyInviteReceived {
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

export interface FamilyState {
  family: FamilySummary | null;
  myRole: FamilyRole | null;
  members: FamilyMember[];
  pendingInvitesSent: FamilyInviteSent[];
  pendingInvitesReceived: FamilyInviteReceived[];
}

export interface LeaveFamilyResult {
  left: boolean;
  familyDissolved: boolean;
}

export interface FamilyOpenInvoiceCardBreakdown extends OpenInvoiceCardBreakdown {
  member: FamilyMemberBasic;
}

export interface FamilyMemberFinanceBreakdown {
  member: FamilyMemberBasic;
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
  available_cash: FinanceSummary['available_cash'];
  monthly_summary: FinanceSummary['monthly_summary'];
  last_6_months: MonthlyChartPoint[];
  open_invoices_total_cents: number;
  open_invoices_breakdown: FamilyOpenInvoiceCardBreakdown[];
  monthly_account_expenses_cents: number;
  monthly_card_expenses_cents: number;
  spending_by_member: FamilyMemberFinanceBreakdown[];
}

export interface FamilyExpenseItem extends Expense {
  member: FamilyMemberBasic;
  category_name: string;
  category_color: string | null;
  credit_card_name: string | null;
  credit_card_last_four: string | null;
  credit_card_brand: CreditCardBrand | null;
}

export interface FamilyIncomeItem extends Income {
  member: FamilyMemberBasic;
  category_name: string;
  category_color: string | null;
  credit_card_name: string | null;
}

export interface FamilyMemberSpendingPoint {
  member: FamilyMemberBasic;
  total_cents: number;
  account_cents: number;
  card_cents: number;
  percentage: number;
}

export interface FamilyFinanceAnalyticsResponse extends SpendingAnalyticsData {
  mode: 'month' | 'year';
  year: number;
  month?: number;
  member_spending: FamilyMemberSpendingPoint[];
}

export interface FamilyCreditCardWithSummary extends CreditCardWithSummary {
  member: FamilyMemberBasic;
}

export interface FamilyCreditCardAlert extends CreditCardAlert {
  member: FamilyMemberBasic;
}

export interface FamilyCreditCardListResponse {
  cards: FamilyCreditCardWithSummary[];
  open_invoices_total_cents: number;
  alerts: FamilyCreditCardAlert[];
}

export interface FamilyCreditCardInvoiceDetails {
  card: CreditCard;
  member: FamilyMemberBasic;
  invoice: InvoiceSummary;
  expenses: FamilyExpenseItem[];
  used_limit_cents: number;
  available_limit_cents: number;
}

export interface FamilyCreditCardAnalyticsResponse extends CreditCardAnalytics {
  member: FamilyMemberBasic;
}

export interface FamilyMemberPatrimonyBreakdown {
  member: FamilyMemberBasic;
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
  member: FamilyMemberBasic;
}

export interface FamilyUpcomingExpenseEvent extends UpcomingExpenseEvent {
  member: FamilyMemberBasic;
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
  member: FamilyMemberBasic;
}

export interface FamilyConsolidatedTickerHolder {
  member: FamilyMemberBasic;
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

export interface FamilyFixedIncomeItem extends FixedIncomeItem {
  member: FamilyMemberBasic;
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
  member: FamilyMemberBasic;
}

export interface FamilyDividendsResponse {
  year: number;
  upcoming: FamilyDividendItem[];
  history: FamilyDividendItem[];
  metrics: PassiveIncomeAggregationResult;
}

export interface CreateFamilyPayload {
  name: string;
}

export interface CreateInvitePayload {
  identifier: string;
  role: FamilyRole;
}

export interface CreateMemberAccountPayload {
  name: string;
  username: string;
  email?: string | null;
  password: string;
  familyRole: FamilyRole;
}
