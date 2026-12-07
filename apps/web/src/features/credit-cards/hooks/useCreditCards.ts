import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { creditCardsApi } from '../services/credit-cards-api';
import type {
  CreateCreditCardPayload,
  CreditCardAnalyticsFilter,
  UpdateCreditCardPayload,
} from '../types';

export const CREDIT_CARDS_KEYS = {
  all: ['credit-cards'] as const,
  list: () => [...CREDIT_CARDS_KEYS.all, 'list'] as const,
  alerts: () => [...CREDIT_CARDS_KEYS.all, 'alerts'] as const,
  invoice: (id: string, month: string) => [...CREDIT_CARDS_KEYS.all, 'invoice', id, month] as const,
  analytics: (id: string, filter: CreditCardAnalyticsFilter) =>
    [...CREDIT_CARDS_KEYS.all, 'analytics', id, filter.mode, filter.year, filter.month ?? null] as const,
};

export function useCreditCards() {
  return useQuery({
    queryKey: CREDIT_CARDS_KEYS.list(),
    queryFn: () => creditCardsApi.listCards(),
  });
}

export function useCreditCardAlerts() {
  return useQuery({
    queryKey: CREDIT_CARDS_KEYS.alerts(),
    queryFn: () => creditCardsApi.listAlerts(),
  });
}

export function useCreditCardInvoice(cardId: string | null, month: string) {
  return useQuery({
    queryKey: CREDIT_CARDS_KEYS.invoice(cardId ?? '', month),
    queryFn: () => creditCardsApi.getInvoice(cardId!, month),
    enabled: Boolean(cardId && month),
  });
}

export function useCreditCardAnalytics(cardId: string | null, filter: CreditCardAnalyticsFilter) {
  return useQuery({
    queryKey: CREDIT_CARDS_KEYS.analytics(cardId ?? '', filter),
    queryFn: () => creditCardsApi.getAnalytics(cardId!, filter),
    enabled: Boolean(cardId),
  });
}

export function useCreditCardMutations() {
  const queryClient = useQueryClient();

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: CREDIT_CARDS_KEYS.all });
    void queryClient.invalidateQueries({ queryKey: ['finance'] });
    void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
  };

  const createCard = useMutation({
    mutationFn: (payload: CreateCreditCardPayload) => creditCardsApi.createCard(payload),
    onSuccess: invalidateAll,
  });

  const updateCard = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateCreditCardPayload }) =>
      creditCardsApi.updateCard(id, payload),
    onSuccess: invalidateAll,
  });

  const deleteCard = useMutation({
    mutationFn: (id: string) => creditCardsApi.deleteCard(id),
    onSuccess: invalidateAll,
  });

  const payInvoice = useMutation({
    mutationFn: ({ id, month, paidDate }: { id: string; month: string; paidDate?: string }) =>
      creditCardsApi.payInvoice(id, month, paidDate),
    onSuccess: invalidateAll,
  });

  const reopenInvoice = useMutation({
    mutationFn: ({ id, month }: { id: string; month: string }) =>
      creditCardsApi.reopenInvoice(id, month),
    onSuccess: invalidateAll,
  });

  return {
    createCard,
    updateCard,
    deleteCard,
    payInvoice,
    reopenInvoice,
  };
}
