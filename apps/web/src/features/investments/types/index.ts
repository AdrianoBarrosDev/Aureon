export type AssetType = 'stock' | 'fii' | 'etf' | 'bdr' | 'fixed_income' | 'other';

export type PriceSource = 'manual' | 'external_api';

export type InvestmentTransactionType = 'buy' | 'sell';

export interface Asset {
  id: string;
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
  asset_id: string;
  quantity: number;
  average_price_cents: number;
  total_cost_cents: number;
  realized_pnl_cents: number;
  updated_at: string;
}

export interface AssetDetailResponse {
  asset: Asset;
  position: InvestmentPosition | null;
  latest_price_cents: number | null;
  latest_price_date: string | null;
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

export interface CreateAssetPayload {
  ticker: string;
  name: string;
  asset_type: AssetType;
  description?: string | null;
}

export type UpdateAssetPayload = Partial<CreateAssetPayload>;

export interface RecordTransactionPayload {
  asset_id: string;
  transaction_type: InvestmentTransactionType;
  quantity: number;
  unit_price_cents: number;
  fees_cents?: number;
  transaction_date: string;
  notes?: string | null;
  record_cash_transaction?: boolean;
}

export interface UpdatePricePayload {
  price_cents: number;
  reference_date?: string;
}

export interface TransactionFilters {
  assetId?: string;
  transactionType?: InvestmentTransactionType;
  startDate?: string;
  endDate?: string;
}

export type FixedIncomeProductType = 'cdb' | 'lci_lca' | 'tesouro' | 'other';
export type FixedIncomeIndexer = 'cdi' | 'selic' | 'ipca' | 'prefixado';

export interface FixedIncomeItem {
  id: string;
  name: string;
  institution: string | null;
  product_type: FixedIncomeProductType;
  indexer: FixedIncomeIndexer;
  rate_value: number;
  principal_cents: number;
  application_date: string;
  maturity_date: string | null;
  notes: string | null;
  status: 'active' | 'redeemed';
  business_days: number;
  current_value_cents: number;
  yield_cents: number;
  yield_percent: number;
}

export interface FixedIncomeListResponse {
  items: FixedIncomeItem[];
  summary: {
    total_principal_cents: number;
    total_current_value_cents: number;
    total_yield_cents: number;
    count: number;
  };
  settings: {
    cdi_annual_rate: number;
  };
}

export interface CreateFixedIncomePayload {
  name: string;
  institution?: string | null;
  product_type: FixedIncomeProductType;
  indexer: FixedIncomeIndexer;
  rate_value: number;
  principal_cents: number;
  application_date: string;
  maturity_date?: string | null;
  notes?: string | null;
  record_cash_transaction?: boolean;
}
