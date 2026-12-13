import { apiClient } from '../../../services/api-client';
import type {
  AdminCreateUserPayload,
  AdminUpdateUserPayload,
  AdminUserSummary,
  AuthStatusResponse,
  ChangePasswordPayload,
  LoginPayload,
  RegisterPayload,
  SystemSettings,
  UpdateMePayload,
  UpdateSystemSettingsPayload,
} from '../types';

export const authApi = {
  getStatus: () => apiClient.get<AuthStatusResponse>('/api/v1/auth/status'),

  login: (payload: LoginPayload) =>
    apiClient.post<{ user: AdminUserSummary }>('/api/v1/auth/login', payload),

  register: (payload: RegisterPayload) =>
    apiClient.post<{ user: AdminUserSummary }>('/api/v1/auth/register', payload),

  logout: () => apiClient.post<{ loggedOut: boolean }>('/api/v1/auth/logout', {}),

  getMe: () => apiClient.get<{ user: AdminUserSummary }>('/api/v1/auth/me'),

  updateMe: (payload: UpdateMePayload) =>
    apiClient.patch<{ user: AdminUserSummary }>('/api/v1/auth/me', payload),

  changePassword: (payload: ChangePasswordPayload) =>
    apiClient.post<{ user: AdminUserSummary }>('/api/v1/auth/change-password', payload),

  listUsers: () => apiClient.get<{ users: AdminUserSummary[] }>('/api/v1/users'),

  createUser: (payload: AdminCreateUserPayload) =>
    apiClient.post<{ user: AdminUserSummary }>('/api/v1/users', payload),

  updateUser: (id: string, payload: AdminUpdateUserPayload) =>
    apiClient.patch<{ user: AdminUserSummary }>(
      `/api/v1/users/${encodeURIComponent(id)}`,
      payload,
    ),

  deleteUser: (id: string, currentPassword: string) =>
    apiClient.delete<{ deleted: boolean }>(`/api/v1/users/${encodeURIComponent(id)}`, {
      currentPassword,
    }),

  getSystemSettings: () => apiClient.get<SystemSettings>('/api/v1/settings/system'),

  updateSystemSettings: (payload: UpdateSystemSettingsPayload) =>
    apiClient.put<SystemSettings>('/api/v1/settings/system', payload),
};
