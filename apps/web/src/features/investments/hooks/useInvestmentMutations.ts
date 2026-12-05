import { useMutation, useQueryClient } from '@tanstack/react-query';
import { investmentsApi } from '../services/investments-api';
import type {
  CreateAssetPayload,
  RecordTransactionPayload,
  UpdateAssetPayload,
  UpdatePricePayload,
} from '../types';

export function useInvestmentMutations() {
  const queryClient = useQueryClient();

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['investments'] });
    void queryClient.invalidateQueries({ queryKey: ['finance'] });
  };

  const createAsset = useMutation({
    mutationFn: (payload: CreateAssetPayload) => investmentsApi.createAsset(payload),
    onSuccess: invalidateAll,
  });

  const updateAsset = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateAssetPayload }) =>
      investmentsApi.updateAsset(id, payload),
    onSuccess: invalidateAll,
  });

  const deleteAsset = useMutation({
    mutationFn: (id: string) => investmentsApi.deleteAsset(id),
    onSuccess: invalidateAll,
  });

  const recordTransaction = useMutation({
    mutationFn: (payload: RecordTransactionPayload) => investmentsApi.recordTransaction(payload),
    onSuccess: invalidateAll,
  });

  const deleteTransaction = useMutation({
    mutationFn: (id: string) => investmentsApi.deleteTransaction(id),
    onSuccess: invalidateAll,
  });

  const updatePrice = useMutation({
    mutationFn: ({ assetId, payload }: { assetId: string; payload: UpdatePricePayload }) =>
      investmentsApi.updatePrice(assetId, payload),
    onSuccess: invalidateAll,
  });

  return {
    createAsset,
    updateAsset,
    deleteAsset,
    recordTransaction,
    deleteTransaction,
    updatePrice,
  };
}
