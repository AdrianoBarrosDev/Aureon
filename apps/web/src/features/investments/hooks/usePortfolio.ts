import { useQuery } from '@tanstack/react-query';
import { investmentsApi } from '../services/investments-api';
import type { TransactionFilters } from '../types';

export const investmentKeys = {
  all: ['investments'] as const,
  portfolio: () => ['investments', 'portfolio'] as const,
  assets: (search?: string) => ['investments', 'assets', search ?? ''] as const,
  assetDetail: (id: string) => ['investments', 'asset-detail', id] as const,
  priceHistory: (id: string) => ['investments', 'price-history', id] as const,
  transactions: (filters: TransactionFilters) =>
    ['investments', 'transactions', filters] as const,
};

export function usePortfolio() {
  return useQuery({
    queryKey: investmentKeys.portfolio(),
    queryFn: () => investmentsApi.getPortfolio(),
  });
}

export function useAssets(search?: string) {
  return useQuery({
    queryKey: investmentKeys.assets(search),
    queryFn: () => investmentsApi.listAssets(search),
  });
}

export function useAssetDetail(assetId: string | null) {
  return useQuery({
    queryKey: investmentKeys.assetDetail(assetId ?? ''),
    queryFn: () => investmentsApi.getAssetById(assetId!),
    enabled: Boolean(assetId),
  });
}

export function usePriceHistory(assetId: string | null) {
  return useQuery({
    queryKey: investmentKeys.priceHistory(assetId ?? ''),
    queryFn: () => investmentsApi.getPriceHistory(assetId!),
    enabled: Boolean(assetId),
  });
}

export function useInvestmentTransactions(filters: TransactionFilters = {}) {
  return useQuery({
    queryKey: investmentKeys.transactions(filters),
    queryFn: () => investmentsApi.listTransactions(filters),
  });
}
