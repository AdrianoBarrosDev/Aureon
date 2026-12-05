import { useMutation, useQueryClient } from '@tanstack/react-query';
import { financeApi } from '../services/finance-api';
import type {
  CreateExpensePayload,
  CreateIncomePayload,
  UpdateExpensePayload,
  UpdateIncomePayload,
} from '../types';
import { financeQueryKeys } from './useFinance';

export function useFinanceMutations() {
  const queryClient = useQueryClient();

  const invalidateFinance = () => {
    void queryClient.invalidateQueries({ queryKey: financeQueryKeys.all });
  };

  const createIncome = useMutation({
    mutationFn: (payload: CreateIncomePayload) => financeApi.createIncome(payload),
    onSuccess: invalidateFinance,
  });

  const updateIncome = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateIncomePayload }) =>
      financeApi.updateIncome(id, payload),
    onSuccess: invalidateFinance,
  });

  const deleteIncome = useMutation({
    mutationFn: (id: string) => financeApi.deleteIncome(id),
    onSuccess: invalidateFinance,
  });

  const createExpense = useMutation({
    mutationFn: (payload: CreateExpensePayload) => financeApi.createExpense(payload),
    onSuccess: invalidateFinance,
  });

  const updateExpense = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateExpensePayload }) =>
      financeApi.updateExpense(id, payload),
    onSuccess: invalidateFinance,
  });

  const deleteExpense = useMutation({
    mutationFn: (id: string) => financeApi.deleteExpense(id),
    onSuccess: invalidateFinance,
  });

  return {
    createIncome,
    updateIncome,
    deleteIncome,
    createExpense,
    updateExpense,
    deleteExpense,
  };
}
