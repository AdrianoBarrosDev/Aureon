import { apiClient } from '../../../services/api-client';
import type {
  BackupInfo,
  BackupListResponse,
  JsonImportResult,
  RestoreResult,
} from '../types';

export const backupApi = {
  listBackups: () => apiClient.get<BackupListResponse>('/api/v1/backup'),

  createBackup: () => apiClient.post<BackupInfo>('/api/v1/backup', {}),

  getDownloadUrl: (filename: string) =>
    `/api/v1/backup/${encodeURIComponent(filename)}/download`,

  getExportUrl: () => '/api/v1/backup/export',

  importJson: (payload: unknown, currentPassword: string) =>
    apiClient.post<JsonImportResult>('/api/v1/backup/import', {
      payload,
      currentPassword,
    }),

  restoreBackup: (filename: string, currentPassword: string) =>
    apiClient.post<RestoreResult>('/api/v1/backup/restore', {
      filename,
      confirm: true,
      currentPassword,
    }),
};
