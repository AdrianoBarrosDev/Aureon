import { useQuery } from '@tanstack/react-query';
import type { SpendingAnalyticsMode } from '../../../components/common/SpendingAnalyticsSection';
import { familyApi } from '../services/family-api';
import type { FamilyDashboardPeriod } from '../types';

export const familyKeys = {
  all: ['family'] as const,
  info: () => [...familyKeys.all, 'info'] as const,
  dashboardSummary: (memberId?: string) =>
    [...familyKeys.all, 'dashboard', 'summary', memberId ?? 'all'] as const,
  dashboardEvolution: (period: FamilyDashboardPeriod, memberId?: string) =>
    [...familyKeys.all, 'dashboard', 'evolution', period, memberId ?? 'all'] as const,
  dashboardEvents: (days: number, memberId?: string) =>
    [...familyKeys.all, 'dashboard', 'events', days, memberId ?? 'all'] as const,
  financeSummary: (year: number, month: number, memberId?: string) =>
    [...familyKeys.all, 'finance', 'summary', year, month, memberId ?? 'all'] as const,
  expenses: (filters: {
    startDate?: string;
    endDate?: string;
    memberId?: string;
    paymentStatus?: 'paid' | 'pending';
    categoryName?: string;
  }) => [...familyKeys.all, 'finance', 'expenses', filters] as const,
  incomes: (filters: { startDate?: string; endDate?: string; memberId?: string }) =>
    [...familyKeys.all, 'finance', 'incomes', filters] as const,
  financeAnalytics: (
    mode: SpendingAnalyticsMode,
    year: number,
    month?: number,
    memberId?: string,
  ) =>
    [
      ...familyKeys.all,
      'finance',
      'analytics',
      mode,
      year,
      mode === 'month' ? month : 'all',
      memberId ?? 'all',
    ] as const,
  creditCards: (memberId?: string) =>
    [...familyKeys.all, 'credit-cards', memberId ?? 'all'] as const,
  creditCardInvoice: (cardId: string, month: string) =>
    [...familyKeys.all, 'credit-cards', cardId, 'invoice', month] as const,
  creditCardAnalytics: (
    cardId: string,
    mode: SpendingAnalyticsMode,
    year: number,
    month?: number,
  ) =>
    [
      ...familyKeys.all,
      'credit-cards',
      cardId,
      'analytics',
      mode,
      year,
      mode === 'month' ? month : 'all',
    ] as const,
  portfolio: (memberId?: string) =>
    [...familyKeys.all, 'investments', 'portfolio', memberId ?? 'all'] as const,
  fixedIncome: (memberId?: string) =>
    [...familyKeys.all, 'investments', 'fixed-income', memberId ?? 'all'] as const,
  dividends: (year: number, memberId?: string) =>
    [...familyKeys.all, 'dividends', year, memberId ?? 'all'] as const,
};

export function useFamilyInfo(enabled = true) {
  return useQuery({
    queryKey: familyKeys.info(),
    queryFn: familyApi.getMyFamily,
    enabled,
    staleTime: 30_000,
  });
}

export function useFamilyDashboardSummary(memberId?: string, enabled = true) {
  return useQuery({
    queryKey: familyKeys.dashboardSummary(memberId),
    queryFn: () => familyApi.getDashboardSummary(memberId),
    enabled,
  });
}

export function useFamilyDashboardEvolution(
  period: FamilyDashboardPeriod,
  memberId?: string,
  enabled = true,
) {
  return useQuery({
    queryKey: familyKeys.dashboardEvolution(period, memberId),
    queryFn: () => familyApi.getDashboardEvolution(period, memberId),
    enabled,
  });
}

export function useFamilyDashboardEvents(days = 30, memberId?: string, enabled = true) {
  return useQuery({
    queryKey: familyKeys.dashboardEvents(days, memberId),
    queryFn: () => familyApi.getDashboardEvents(days, memberId),
    enabled,
  });
}

export function useFamilyFinanceSummary(
  year: number,
  month: number,
  memberId?: string,
  enabled = true,
) {
  return useQuery({
    queryKey: familyKeys.financeSummary(year, month, memberId),
    queryFn: () => familyApi.getFinanceSummary(year, month, memberId),
    enabled,
  });
}

export function useFamilyExpenses(
  filters: {
    startDate?: string;
    endDate?: string;
    memberId?: string;
    paymentStatus?: 'paid' | 'pending';
    categoryName?: string;
  },
  enabled = true,
) {
  return useQuery({
    queryKey: familyKeys.expenses(filters),
    queryFn: () => familyApi.listExpenses(filters),
    enabled,
  });
}

export function useFamilyIncomes(
  filters: { startDate?: string; endDate?: string; memberId?: string },
  enabled = true,
) {
  return useQuery({
    queryKey: familyKeys.incomes(filters),
    queryFn: () => familyApi.listIncomes(filters),
    enabled,
  });
}

export function useFamilyFinanceAnalytics(
  filters: {
    mode: SpendingAnalyticsMode;
    year: number;
    month?: number;
    memberId?: string;
  },
  enabled = true,
) {
  return useQuery({
    queryKey: familyKeys.financeAnalytics(
      filters.mode,
      filters.year,
      filters.month,
      filters.memberId,
    ),
    queryFn: () => familyApi.getFinanceAnalytics(filters),
    enabled,
  });
}

export function useFamilyCreditCards(memberId?: string, enabled = true) {
  return useQuery({
    queryKey: familyKeys.creditCards(memberId),
    queryFn: () => familyApi.listCreditCards(memberId),
    enabled,
  });
}

export function useFamilyCreditCardInvoice(cardId: string | null, month: string, enabled = true) {
  return useQuery({
    queryKey: familyKeys.creditCardInvoice(cardId ?? '', month),
    queryFn: () => familyApi.getCreditCardInvoice(cardId!, month),
    enabled: Boolean(cardId) && enabled,
  });
}

export function useFamilyCreditCardAnalytics(
  cardId: string | null,
  filters: { mode: SpendingAnalyticsMode; year: number; month?: number },
  enabled = true,
) {
  return useQuery({
    queryKey: familyKeys.creditCardAnalytics(
      cardId ?? '',
      filters.mode,
      filters.year,
      filters.month,
    ),
    queryFn: () => familyApi.getCreditCardAnalytics(cardId!, filters),
    enabled: Boolean(cardId) && enabled,
  });
}

export function useFamilyInvestmentsPortfolio(memberId?: string, enabled = true) {
  return useQuery({
    queryKey: familyKeys.portfolio(memberId),
    queryFn: () => familyApi.getInvestmentsPortfolio(memberId),
    enabled,
  });
}

export function useFamilyFixedIncome(memberId?: string, enabled = true) {
  return useQuery({
    queryKey: familyKeys.fixedIncome(memberId),
    queryFn: () => familyApi.getFixedIncome(memberId),
    enabled,
  });
}

export function useFamilyDividends(year: number, memberId?: string, enabled = true) {
  return useQuery({
    queryKey: familyKeys.dividends(year, memberId),
    queryFn: () => familyApi.getDividends(year, memberId),
    enabled,
  });
}
