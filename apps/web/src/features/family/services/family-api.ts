import { apiClient } from '../../../services/api-client';
import type { SpendingAnalyticsMode } from '../../../components/common/SpendingAnalyticsSection';
import type {
  CreateFamilyPayload,
  CreateInvitePayload,
  CreateMemberAccountPayload,
  FamilyCreditCardAnalyticsResponse,
  FamilyCreditCardInvoiceDetails,
  FamilyCreditCardListResponse,
  FamilyDashboardEventsResponse,
  FamilyDashboardEvolutionResponse,
  FamilyDashboardPeriod,
  FamilyDashboardSummaryResponse,
  FamilyDividendsResponse,
  FamilyExpenseItem,
  FamilyFinanceAnalyticsResponse,
  FamilyFinanceSummaryResponse,
  FamilyFixedIncomeResponse,
  FamilyIncomeItem,
  FamilyInviteReceived,
  FamilyInviteSent,
  FamilyMember,
  FamilyPortfolioResponse,
  FamilyRole,
  FamilyState,
  FamilySummary,
  LeaveFamilyResult,
} from '../types';

function buildQuery(params: Record<string, string | number | undefined | null>): string {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      qs.set(key, String(value));
    }
  });
  const encoded = qs.toString();
  return encoded ? `?${encoded}` : '';
}

export const familyApi = {
  // Management
  getMyFamily: () => apiClient.get<FamilyState>('/api/v1/family'),
  createFamily: (payload: CreateFamilyPayload) =>
    apiClient.post<FamilyState>('/api/v1/family', payload),
  renameFamily: (name: string) =>
    apiClient.patch<{ family: FamilySummary }>('/api/v1/family', { name }),
  deleteFamily: (currentPassword: string) =>
    apiClient.delete<{ deleted: boolean }>('/api/v1/family', { currentPassword }),
  leaveFamily: () => apiClient.post<LeaveFamilyResult>('/api/v1/family/leave', {}),

  listReceivedInvites: () =>
    apiClient.get<{ invites: FamilyInviteReceived[] }>('/api/v1/family/invites/received'),
  createInvite: (payload: CreateInvitePayload) =>
    apiClient.post<{ invite: FamilyInviteSent }>('/api/v1/family/invites', payload),
  cancelInvite: (inviteId: string) =>
    apiClient.delete<{ cancelled: boolean }>(`/api/v1/family/invites/${inviteId}`),
  acceptInvite: (inviteId: string) =>
    apiClient.post<FamilyState>(`/api/v1/family/invites/${inviteId}/accept`, {}),
  declineInvite: (inviteId: string) =>
    apiClient.post<{ declined: boolean }>(`/api/v1/family/invites/${inviteId}/decline`, {}),

  createMemberAccount: (payload: CreateMemberAccountPayload) =>
    apiClient.post<{ member: FamilyMember }>('/api/v1/family/members/create-account', payload),
  updateMemberRole: (userId: string, role: FamilyRole) =>
    apiClient.patch<{ member: FamilyMember }>(`/api/v1/family/members/${userId}`, { role }),
  removeMember: (userId: string) =>
    apiClient.delete<{ removed: boolean }>(`/api/v1/family/members/${userId}`),

  // Overview: Dashboard
  getDashboardSummary: (memberId?: string) =>
    apiClient.get<FamilyDashboardSummaryResponse>(
      `/api/v1/family/dashboard/summary${buildQuery({ memberId })}`,
    ),
  getDashboardEvolution: (period: FamilyDashboardPeriod, memberId?: string) =>
    apiClient.get<FamilyDashboardEvolutionResponse>(
      `/api/v1/family/dashboard/evolution${buildQuery({ period, memberId })}`,
    ),
  getDashboardEvents: (days = 30, memberId?: string) =>
    apiClient.get<FamilyDashboardEventsResponse>(
      `/api/v1/family/dashboard/events${buildQuery({ days, memberId })}`,
    ),

  // Overview: Finance
  getFinanceSummary: (year: number, month: number, memberId?: string) =>
    apiClient.get<FamilyFinanceSummaryResponse>(
      `/api/v1/family/finance/summary${buildQuery({ year, month, memberId })}`,
    ),
  listExpenses: (filters: {
    startDate?: string;
    endDate?: string;
    memberId?: string;
    paymentStatus?: 'paid' | 'pending';
    categoryName?: string;
  }) => apiClient.get<FamilyExpenseItem[]>(`/api/v1/family/finance/expenses${buildQuery(filters)}`),
  listIncomes: (filters: { startDate?: string; endDate?: string; memberId?: string }) =>
    apiClient.get<FamilyIncomeItem[]>(`/api/v1/family/finance/incomes${buildQuery(filters)}`),
  getFinanceAnalytics: (filters: {
    mode: SpendingAnalyticsMode;
    year: number;
    month?: number;
    memberId?: string;
  }) =>
    apiClient.get<FamilyFinanceAnalyticsResponse>(
      `/api/v1/family/finance/analytics${buildQuery({
        mode: filters.mode,
        year: filters.year,
        month: filters.mode === 'month' ? filters.month : undefined,
        memberId: filters.memberId,
      })}`,
    ),

  // Overview: Credit Cards
  listCreditCards: (memberId?: string) =>
    apiClient.get<FamilyCreditCardListResponse>(
      `/api/v1/family/credit-cards${buildQuery({ memberId })}`,
    ),
  getCreditCardInvoice: (cardId: string, month: string) =>
    apiClient.get<FamilyCreditCardInvoiceDetails>(
      `/api/v1/family/credit-cards/${cardId}/invoices/${month}`,
    ),
  getCreditCardAnalytics: (
    cardId: string,
    filters: { mode: SpendingAnalyticsMode; year: number; month?: number },
  ) =>
    apiClient.get<FamilyCreditCardAnalyticsResponse>(
      `/api/v1/family/credit-cards/${cardId}/analytics${buildQuery({
        mode: filters.mode,
        year: filters.year,
        month: filters.mode === 'month' ? filters.month : undefined,
      })}`,
    ),

  // Overview: Investments & Dividends
  getInvestmentsPortfolio: (memberId?: string) =>
    apiClient.get<FamilyPortfolioResponse>(
      `/api/v1/family/investments/portfolio${buildQuery({ memberId })}`,
    ),
  getFixedIncome: (memberId?: string) =>
    apiClient.get<FamilyFixedIncomeResponse>(
      `/api/v1/family/investments/fixed-income${buildQuery({ memberId })}`,
    ),
  getDividends: (year: number, memberId?: string) =>
    apiClient.get<FamilyDividendsResponse>(
      `/api/v1/family/dividends${buildQuery({ year, memberId })}`,
    ),
};
