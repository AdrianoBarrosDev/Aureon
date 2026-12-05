import { apiClient } from '../../../services/api-client';
import type {
  CreateDividendPayload,
  DividendFilters,
  DividendsHistoryResponse,
  DividendsUpcomingResponse,
  DividendWithAsset,
  UpdateDividendPayload,
  UpdateDividendStatusPayload,
} from '../types';

function buildQueryString(params: Record<string, string | number | undefined>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== '') {
      search.set(key, String(value));
    }
  }
  const qs = search.toString();
  return qs ? `?${qs}` : '';
}

export const dividendsApi = {
  list: (filters: DividendFilters = {}) =>
    apiClient.get<DividendWithAsset[]>(
      `/api/v1/dividends${buildQueryString({
        assetId: filters.assetId,
        eventType: filters.eventType,
        paymentStatus: filters.paymentStatus,
        year: filters.year,
        startDate: filters.startDate,
        endDate: filters.endDate,
      })}`,
    ),

  getUpcoming: (currentDate?: string, year?: number) =>
    apiClient.get<DividendsUpcomingResponse>(
      `/api/v1/dividends/upcoming${buildQueryString({ currentDate, year })}`,
    ),

  getHistory: (year?: number) =>
    apiClient.get<DividendsHistoryResponse>(
      `/api/v1/dividends/history${buildQueryString({ year })}`,
    ),

  create: (payload: CreateDividendPayload) =>
    apiClient.post<DividendWithAsset>('/api/v1/dividends', payload),

  update: (id: string, payload: UpdateDividendPayload) =>
    apiClient.put<DividendWithAsset>(`/api/v1/dividends/${id}`, payload),

  updateStatus: (id: string, payload: UpdateDividendStatusPayload) =>
    apiClient.patch<DividendWithAsset>(`/api/v1/dividends/${id}/status`, payload),

  remove: (id: string) =>
    apiClient.delete<{ deleted: boolean }>(`/api/v1/dividends/${id}`),
};
