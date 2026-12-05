import { useMutation, useQueryClient } from '@tanstack/react-query';
import { dividendsApi } from '../services/dividends-api';
import type {
  CreateDividendPayload,
  UpdateDividendPayload,
  UpdateDividendStatusPayload,
} from '../types';
import { dividendKeys } from './useDividends';

export function useDividendMutations() {
  const queryClient = useQueryClient();

  const invalidateRelated = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: dividendKeys.all }),
      queryClient.invalidateQueries({ queryKey: ['finance'] }),
      queryClient.invalidateQueries({ queryKey: ['investments'] }),
    ]);
  };

  const createDividend = useMutation({
    mutationFn: (payload: CreateDividendPayload) => dividendsApi.create(payload),
    onSuccess: invalidateRelated,
  });

  const updateDividend = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateDividendPayload }) =>
      dividendsApi.update(id, payload),
    onSuccess: invalidateRelated,
  });

  const updateDividendStatus = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateDividendStatusPayload }) =>
      dividendsApi.updateStatus(id, payload),
    onSuccess: invalidateRelated,
  });

  const deleteDividend = useMutation({
    mutationFn: (id: string) => dividendsApi.remove(id),
    onSuccess: invalidateRelated,
  });

  return {
    createDividend,
    updateDividend,
    updateDividendStatus,
    deleteDividend,
  };
}
