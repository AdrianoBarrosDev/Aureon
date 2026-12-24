import { apiClient, resolveApiUrl } from '../../../services/api-client';
import type { JsonImportResult } from '../types';

export const backupApi = {
  getExportUrl: () => resolveApiUrl('/api/v1/backup/export'),

  importJson: (payload: unknown, currentPassword: string) =>
    apiClient.post<JsonImportResult>('/api/v1/backup/import', {
      payload,
      currentPassword,
    }),
};
