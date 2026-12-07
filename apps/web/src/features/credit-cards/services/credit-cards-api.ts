import { apiClient } from '../../../services/api-client';
import type {
  CreateCreditCardPayload,
  CreditCard,
  CreditCardAlert,
  CreditCardAnalytics,
  CreditCardAnalyticsFilter,
  CreditCardInvoiceDetails,
  CreditCardListResponse,
  UpdateCreditCardPayload,
} from '../types';

export const creditCardsApi = {
  listCards: () => apiClient.get<CreditCardListResponse>('/api/v1/credit-cards'),

  listAlerts: () => apiClient.get<CreditCardAlert[]>('/api/v1/credit-cards/alerts'),

  createCard: (payload: CreateCreditCardPayload) =>
    apiClient.post<CreditCard>('/api/v1/credit-cards', payload),

  updateCard: (id: string, payload: UpdateCreditCardPayload) =>
    apiClient.put<CreditCard>(`/api/v1/credit-cards/${id}`, payload),

  deleteCard: (id: string) =>
    apiClient.delete<{ deleted: boolean }>(`/api/v1/credit-cards/${id}`),

  getInvoice: (id: string, month: string) =>
    apiClient.get<CreditCardInvoiceDetails>(`/api/v1/credit-cards/${id}/invoices/${month}`),

  getAnalytics: (id: string, filter: CreditCardAnalyticsFilter) => {
    const params = new URLSearchParams({
      mode: filter.mode,
      year: String(filter.year),
    });
    if (filter.mode === 'month' && filter.month !== undefined) {
      params.set('month', String(filter.month));
    }
    return apiClient.get<CreditCardAnalytics>(`/api/v1/credit-cards/${id}/analytics?${params.toString()}`);
  },

  payInvoice: (id: string, month: string, paidDate?: string) =>
    apiClient.post<CreditCardInvoiceDetails>(`/api/v1/credit-cards/${id}/invoices/${month}/pay`, {
      paid_date: paidDate,
      create_cash_transaction: true,
    }),

  reopenInvoice: (id: string, month: string) =>
    apiClient.post<CreditCardInvoiceDetails>(
      `/api/v1/credit-cards/${id}/invoices/${month}/reopen`,
      {},
    ),
};
