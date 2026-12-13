export type AssetType = 'stock' | 'fii' | 'etf' | 'bdr' | 'fixed_income' | 'other';

export type PriceSource = 'manual' | 'external_api';

export type InvestmentTransactionType = 'buy' | 'sell';

export interface Asset {
  id: string;
  user_id?: string | null;
  ticker: string;
  name: string;
  asset_type: AssetType;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface AssetPrice {
  id: string;
  asset_id: string;
  price_cents: number;
  reference_date: string;
  source: PriceSource;
  created_at: string;
}

export interface InvestmentTransaction {
  id: string;
  user_id?: string | null;
  asset_id: string;
  transaction_type: InvestmentTransactionType;
  quantity: number;
  unit_price_cents: number;
  fees_cents: number;
  transaction_date: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface InvestmentTransactionWithAsset extends InvestmentTransaction {
  ticker: string;
  asset_name: string;
  asset_type: AssetType;
}

export interface InvestmentPosition {
  id: string;
  user_id?: string | null;
  asset_id: string;
  quantity: number;
  average_price_cents: number;
  total_cost_cents: number;
  realized_pnl_cents: number;
  updated_at: string;
}

export interface PortfolioItem {
  asset: Asset;
  quantity: number;
  average_price_cents: number;
  total_cost_cents: number;
  current_price_cents: number | null;
  price_reference_date: string | null;
  price_source: PriceSource | null;
  market_value_cents: number;
  unrealized_pnl_cents: number;
  unrealized_pnl_percent: number;
  realized_pnl_cents: number;
  allocation_percent: number;
}

export interface PortfolioSummary {
  total_market_value_cents: number;
  total_cost_basis_cents: number;
  total_unrealized_pnl_cents: number;
  total_unrealized_pnl_percent: number;
  total_realized_pnl_cents: number;
  total_pnl_cents: number;
  assets_count: number;
}

export interface PortfolioResponse {
  summary: PortfolioSummary;
  positions: PortfolioItem[];
}
