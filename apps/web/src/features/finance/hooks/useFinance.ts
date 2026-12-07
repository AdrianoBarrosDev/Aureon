import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { SpendingAnalyticsFilter } from '../../../components/common/SpendingAnalyticsSection';
import { financeApi } from '../services/finance-api';
import type { UnifiedTransactionItem } from '../types';

export const financeQueryKeys = {
  all: ['finance'] as const,
  categories: () => ['finance', 'categories'] as const,
  incomes: (year: number, month: number, categoryId?: string) =>
    ['finance', 'incomes', year, month, categoryId ?? ''] as const,
  expenses: (year: number, month: number, categoryId?: string) =>
    ['finance', 'expenses', year, month, categoryId ?? ''] as const,
  expenseAnalytics: (filter: SpendingAnalyticsFilter) =>
    ['finance', 'expense-analytics', filter.mode, filter.year, filter.month ?? null] as const,
  summary: (year: number, month: number) => ['finance', 'summary', year, month] as const,
};

function getMonthDateRange(year: number, month: number): { startDate: string; endDate: string } {
  const paddedMonth = String(month).padStart(2, '0');
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const paddedDay = String(lastDay).padStart(2, '0');
  return {
    startDate: `${year}-${paddedMonth}-01`,
    endDate: `${year}-${paddedMonth}-${paddedDay}`,
  };
}

export interface UseFinanceParams {
  year: number;
  month: number;
  categoryId?: string;
  search?: string;
}

export function useFinance({ year, month, categoryId, search }: UseFinanceParams) {
  const { startDate, endDate } = useMemo(() => getMonthDateRange(year, month), [year, month]);

  const categoriesQuery = useQuery({
    queryKey: financeQueryKeys.categories(),
    queryFn: () => financeApi.getCategories(),
  });

  const incomesQuery = useQuery({
    queryKey: financeQueryKeys.incomes(year, month, categoryId),
    queryFn: () => financeApi.getIncomes({ startDate, endDate, categoryId }),
  });

  const expensesQuery = useQuery({
    queryKey: financeQueryKeys.expenses(year, month, categoryId),
    queryFn: () => financeApi.getExpenses({ startDate, endDate, categoryId }),
  });

  const summaryQuery = useQuery({
    queryKey: financeQueryKeys.summary(year, month),
    queryFn: () => financeApi.getSummary(year, month),
  });

  const transactions = useMemo<UnifiedTransactionItem[]>(() => {
    const incomes = incomesQuery.data ?? [];
    const expenses = expensesQuery.data ?? [];

    const mappedIncomes: UnifiedTransactionItem[] = incomes.map((inc) => ({
      id: inc.id,
      kind: 'income',
      description: inc.description,
      amount_cents: inc.amount_cents,
      date: inc.received_date,
      category_id: inc.category_id,
      recurrence: inc.recurrence,
      recurrence_rule_id: inc.recurrence_rule_id ?? null,
      notes: inc.notes,
      rawIncome: inc,
    }));

    const mappedExpenses: UnifiedTransactionItem[] = expenses.map((exp) => ({
      id: exp.id,
      kind: 'expense',
      description: exp.description,
      amount_cents: exp.amount_cents,
      date: exp.expense_date,
      category_id: exp.category_id,
      recurrence: exp.recurrence,
      recurrence_rule_id: exp.recurrence_rule_id ?? null,
      payment_status: exp.payment_status,
      due_date: exp.due_date,
      notes: exp.notes,
      rawExpense: exp,
    }));

    const combined = [...mappedIncomes, ...mappedExpenses].sort((a, b) =>
      b.date.localeCompare(a.date),
    );

    const normalizedSearch = search?.trim().toLowerCase() ?? '';
    if (!normalizedSearch) {
      return combined;
    }

    return combined.filter(
      (item) =>
        item.description.toLowerCase().includes(normalizedSearch) ||
        (item.notes?.toLowerCase().includes(normalizedSearch) ?? false),
    );
  }, [incomesQuery.data, expensesQuery.data, search]);

  return {
    categories: categoriesQuery.data ?? [],
    incomes: incomesQuery.data ?? [],
    expenses: expensesQuery.data ?? [],
    transactions,
    summary: summaryQuery.data,
    isLoading:
      categoriesQuery.isLoading ||
      incomesQuery.isLoading ||
      expensesQuery.isLoading ||
      summaryQuery.isLoading,
    isError:
      categoriesQuery.isError ||
      incomesQuery.isError ||
      expensesQuery.isError ||
      summaryQuery.isError,
  };
}

export function useFinanceExpenseAnalytics(filter: SpendingAnalyticsFilter) {
  return useQuery({
    queryKey: financeQueryKeys.expenseAnalytics(filter),
    queryFn: () => financeApi.getExpenseAnalytics(filter),
  });
}
