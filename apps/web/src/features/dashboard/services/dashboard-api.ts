import { apiClient } from '../../../services/api-client';
import type {
  DashboardEventsResponse,
  DashboardEvolutionResponse,
  DashboardPeriod,
  DashboardSummaryResponse,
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

export const dashboardApi = {
  getSummary: (referenceDate?: string) =>
    apiClient.get<DashboardSummaryResponse>(
      `/api/v1/dashboard/summary${buildQueryString({ referenceDate })}`,
    ),

  getEvolution: (period: DashboardPeriod = '6m', referenceDate?: string) =>
    apiClient.get<DashboardEvolutionResponse>(
      `/api/v1/dashboard/evolution${buildQueryString({ period, referenceDate })}`,
    ),

  getEvents: (referenceDate?: string, days: number = 30) =>
    apiClient.get<DashboardEventsResponse>(
      `/api/v1/dashboard/events${buildQueryString({ referenceDate, days })}`,
    ),
};
