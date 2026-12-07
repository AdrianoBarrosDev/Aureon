import { useMutation, useQueryClient } from '@tanstack/react-query';
import { financeApi } from '../services/finance-api';
import type {
  CreateCategoryPayload,
  CreateExpensePayload,
  CreateIncomePayload,
  DeleteRecurrenceScope,
  UpdateCategoryPayload,
  UpdateExpensePayload,
  UpdateIncomePayload,
} from '../types';
import { financeQueryKeys } from './useFinance';

type DeleteMutationInput = string | { id: string; scope?: DeleteRecurrenceScope };

export function useFinanceMutations() {
  const queryClient = useQueryClient();

  const invalidateFinance = () => {
    void queryClient.invalidateQueries({ queryKey: financeQueryKeys.all });
    void queryClient.invalidateQueries({ queryKey: ['credit-cards'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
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
    mutationFn: (input: DeleteMutationInput) => {
      const id = typeof input === 'string' ? input : input.id;
      const scope = typeof input === 'string' ? 'single' : (input.scope ?? 'single');
      return financeApi.deleteIncome(id, scope);
    },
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
    mutationFn: (input: DeleteMutationInput) => {
      const id = typeof input === 'string' ? input : input.id;
      const scope = typeof input === 'string' ? 'single' : (input.scope ?? 'single');
      return financeApi.deleteExpense(id, scope);
    },
    onSuccess: invalidateFinance,
  });

  const createCategory = useMutation({
    mutationFn: (payload: CreateCategoryPayload) => financeApi.createCategory(payload),
    onSuccess: invalidateFinance,
  });

  const updateCategory = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateCategoryPayload }) =>
      financeApi.updateCategory(id, payload),
    onSuccess: invalidateFinance,
  });

  const deleteCategory = useMutation({
    mutationFn: ({ id, reassign = false }: { id: string; reassign?: boolean }) =>
      financeApi.deleteCategory(id, reassign),
    onSuccess: invalidateFinance,
  });

  return {
    createIncome,
    updateIncome,
    deleteIncome,
    createExpense,
    updateExpense,
    deleteExpense,
    createCategory,
    updateCategory,
    deleteCategory,
  };
}
