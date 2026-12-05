import { useQuery } from '@tanstack/react-query';
import { dashboardApi } from '../services/dashboard-api';

export const dashboardKeys = {
  all: ['dashboard'] as const,
  summary: (referenceDate?: string) => ['dashboard', 'summary', referenceDate ?? ''] as const,
  evolution: (period: string, referenceDate?: string) =>
    ['dashboard', 'evolution', period, referenceDate ?? ''] as const,
  events: (referenceDate?: string, days: number = 30) =>
    ['dashboard', 'events', referenceDate ?? '', days] as const,
};

export function useDashboardSummary(referenceDate?: string) {
  return useQuery({
    queryKey: dashboardKeys.summary(referenceDate),
    queryFn: () => dashboardApi.getSummary(referenceDate),
  });
}
