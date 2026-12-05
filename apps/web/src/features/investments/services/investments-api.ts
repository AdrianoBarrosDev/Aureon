import { apiClient } from '../../../services/api-client';
import type {
  Asset,
  AssetDetailResponse,
  AssetPrice,
  CreateAssetPayload,
  InvestmentPosition,
  InvestmentTransaction,
  InvestmentTransactionWithAsset,
  PortfolioResponse,
  RecordTransactionPayload,
  TransactionFilters,
  UpdateAssetPayload,
  UpdatePricePayload,
} from '../types';

function buildQueryString(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, value);
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export const investmentsApi = {
  getPortfolio: () => apiClient.get<PortfolioResponse>('/api/v1/investments/portfolio'),

  listAssets: (search?: string) =>
    apiClient.get<Asset[]>(`/api/v1/investments/assets${buildQueryString({ search })}`),

  getAssetById: (id: string) =>
    apiClient.get<AssetDetailResponse>(`/api/v1/investments/assets/${id}`),

  createAsset: (payload: CreateAssetPayload) =>
    apiClient.post<Asset>('/api/v1/investments/assets', payload),

  updateAsset: (id: string, payload: UpdateAssetPayload) =>
    apiClient.put<Asset>(`/api/v1/investments/assets/${id}`, payload),

  deleteAsset: (id: string) =>
    apiClient.delete<{ deleted: boolean }>(`/api/v1/investments/assets/${id}`),

  listTransactions: (filters: TransactionFilters = {}) =>
    apiClient.get<InvestmentTransactionWithAsset[]>(
      `/api/v1/investments/transactions${buildQueryString({
        assetId: filters.assetId,
        transactionType: filters.transactionType,
        startDate: filters.startDate,
        endDate: filters.endDate,
      })}`,
    ),

  recordTransaction: (payload: RecordTransactionPayload) =>
    apiClient.post<{ transaction: InvestmentTransaction; position: InvestmentPosition }>(
      '/api/v1/investments/transactions',
      payload,
    ),

  deleteTransaction: (id: string) =>
    apiClient.delete<{ deleted: boolean; position: InvestmentPosition }>(
      `/api/v1/investments/transactions/${id}`,
    ),

  updatePrice: (assetId: string, payload: UpdatePricePayload) =>
    apiClient.post<AssetPrice>(`/api/v1/investments/assets/${assetId}/prices`, payload),

  getPriceHistory: (assetId: string) =>
    apiClient.get<AssetPrice[]>(`/api/v1/investments/assets/${assetId}/prices`),
};
