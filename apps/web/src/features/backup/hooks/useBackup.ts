import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { backupApi } from '../services/backup-api';

export const BACKUPS_QUERY_KEY = ['backups'] as const;

export function useBackup(canManagePhysicalBackups = false) {
  const queryClient = useQueryClient();

  const backupsQuery = useQuery({
    queryKey: BACKUPS_QUERY_KEY,
    queryFn: backupApi.listBackups,
    enabled: canManagePhysicalBackups,
  });

  const createBackupMutation = useMutation({
    mutationFn: backupApi.createBackup,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: BACKUPS_QUERY_KEY });
    },
  });

  const importJsonMutation = useMutation({
    mutationFn: ({
      payload,
      currentPassword,
    }: {
      payload: unknown;
      currentPassword: string;
    }) => backupApi.importJson(payload, currentPassword),
    onSuccess: () => {
      void queryClient.invalidateQueries();
    },
  });

  const restoreBackupMutation = useMutation({
    mutationFn: ({
      filename,
      currentPassword,
    }: {
      filename: string;
      currentPassword: string;
    }) => backupApi.restoreBackup(filename, currentPassword),
    onSuccess: () => {
      void queryClient.invalidateQueries();
    },
  });

  return {
    backupsQuery,
    createBackupMutation,
    importJsonMutation,
    restoreBackupMutation,
  };
}
