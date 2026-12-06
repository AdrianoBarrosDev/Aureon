import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { investmentsApi } from '../services/investments-api';
import type { CreateFixedIncomePayload } from '../types';

export const fixedIncomeKeys = {
  all: ['investments', 'fixed-income'] as const,
};

export function useFixedIncome() {
  return useQuery({
    queryKey: fixedIncomeKeys.all,
    queryFn: () => investmentsApi.listFixedIncome(),
  });
}

export function useFixedIncomeMutations() {
  const queryClient = useQueryClient();

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['investments'] });
    void queryClient.invalidateQueries({ queryKey: ['finance'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const createFixedIncome = useMutation({
    mutationFn: (payload: CreateFixedIncomePayload) => investmentsApi.createFixedIncome(payload),
    onSuccess: invalidateAll,
  });

  const redeemFixedIncome = useMutation({
    mutationFn: ({ id, yield_cents, redeem_date }: { id: string; yield_cents: number; redeem_date?: string }) =>
      investmentsApi.redeemFixedIncome(id, { yield_cents, redeem_date }),
    onSuccess: invalidateAll,
  });

  const deleteFixedIncome = useMutation({
    mutationFn: (id: string) => investmentsApi.deleteFixedIncome(id),
    onSuccess: invalidateAll,
  });

  const updateSettings = useMutation({
    mutationFn: (payload: { cdi_annual_rate: number }) =>
      investmentsApi.updateInvestmentSettings(payload),
    onSuccess: invalidateAll,
  });

  return {
    createFixedIncome,
    redeemFixedIncome,
    deleteFixedIncome,
    updateSettings,
  };
}
