import { useQuery } from '@tanstack/react-query';
import { dashboardApi } from '../services/dashboard-api';
import type { DashboardPeriod } from '../types';
import { dashboardKeys } from './useDashboardSummary';

export function useDashboardEvolution(period: DashboardPeriod = '6m', referenceDate?: string) {
  return useQuery({
    queryKey: dashboardKeys.evolution(period, referenceDate),
    queryFn: () => dashboardApi.getEvolution(period, referenceDate),
  });
}

export function useDashboardEvents(referenceDate?: string, days: number = 30) {
  return useQuery({
    queryKey: dashboardKeys.events(referenceDate, days),
    queryFn: () => dashboardApi.getEvents(referenceDate, days),
  });
}
