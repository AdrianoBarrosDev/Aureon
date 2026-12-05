export type DividendEventType = 'dividend' | 'jcp' | 'fii_yield' | 'amortization' | 'other';

export type DividendPaymentStatus = 'announced' | 'pending' | 'paid' | 'cancelled';

export type AssetType = 'stock' | 'fii' | 'etf' | 'bdr' | 'fixed_income' | 'other';

export interface DividendWithAsset {
  id: string;
  asset_id: string;
  event_type: DividendEventType;
  amount_per_unit_cents: number;
  quantity_reference: number;
  total_amount_cents: number;
  announcement_date: string | null;
  com_date: string;
  ex_date: string | null;
  payment_date: string;
  payment_status: DividendPaymentStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
  ticker: string;
  asset_name: string;
  asset_type: AssetType;
}

export interface MonthlyPassiveIncomeItem {
  month: number;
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

export interface DividendsUpcomingResponse {
  dividends: DividendWithAsset[];
  metrics: PassiveIncomeAggregationResult;
}

export interface DividendsHistoryResponse {
  year: number;
  dividends: DividendWithAsset[];
  metrics: PassiveIncomeAggregationResult;
}

export interface DividendFilters {
  assetId?: string;
  eventType?: DividendEventType;
  paymentStatus?: DividendPaymentStatus;
  year?: number;
  startDate?: string;
  endDate?: string;
}

export interface CreateDividendPayload {
  asset_id: string;
  event_type: DividendEventType;
  amount_per_unit_cents: number;
  quantity_reference?: number;
  announcement_date?: string | null;
  com_date: string;
  ex_date?: string | null;
  payment_date: string;
  payment_status?: DividendPaymentStatus;
  notes?: string | null;
}

export interface UpdateDividendPayload {
  asset_id?: string;
  event_type?: DividendEventType;
  amount_per_unit_cents?: number;
  quantity_reference?: number;
  announcement_date?: string | null;
  com_date?: string;
  ex_date?: string | null;
  payment_date?: string;
  payment_status?: DividendPaymentStatus;
  notes?: string | null;
}

export interface UpdateDividendStatusPayload {
  payment_status: DividendPaymentStatus;
  payment_date?: string;
}
