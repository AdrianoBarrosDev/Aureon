import { useQuery } from '@tanstack/react-query';
import { dividendsApi } from '../services/dividends-api';
import type { DividendFilters } from '../types';

export const dividendKeys = {
  all: ['dividends'] as const,
  list: (filters: DividendFilters) => ['dividends', 'list', filters] as const,
  upcoming: (currentDate?: string, year?: number) =>
    ['dividends', 'upcoming', currentDate ?? '', year ?? ''] as const,
  history: (year?: number) => ['dividends', 'history', year ?? ''] as const,
};

export function useDividendsList(filters: DividendFilters = {}) {
  return useQuery({
    queryKey: dividendKeys.list(filters),
    queryFn: () => dividendsApi.list(filters),
  });
}

export function useUpcomingDividends(currentDate?: string, year?: number) {
  return useQuery({
    queryKey: dividendKeys.upcoming(currentDate, year),
    queryFn: () => dividendsApi.getUpcoming(currentDate, year),
  });
}

export function useDividendsHistory(year?: number) {
  return useQuery({
    queryKey: dividendKeys.history(year),
    queryFn: () => dividendsApi.getHistory(year),
  });
}
