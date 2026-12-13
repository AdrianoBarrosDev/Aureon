import type {
  DividendEventType,
  DividendPaymentStatus,
  PassiveIncomeAggregationResult,
} from '../../../core/financial-engine/types.js';
import type { AssetType } from '../../investments/types/index.js';

export type { DividendEventType, DividendPaymentStatus, PassiveIncomeAggregationResult };

export interface Dividend {
  id: string;
  user_id?: string | null;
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
}

export interface DividendWithAsset extends Dividend {
  ticker: string;
  asset_name: string;
  asset_type: AssetType;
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
