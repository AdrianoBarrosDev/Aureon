import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { backupApi } from '../services/backup-api';

export const BACKUPS_QUERY_KEY = ['backups'] as const;

export function useBackup() {
  const queryClient = useQueryClient();

  const backupsQuery = useQuery({
    queryKey: BACKUPS_QUERY_KEY,
    queryFn: backupApi.listBackups,
  });

  const createBackupMutation = useMutation({
    mutationFn: backupApi.createBackup,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: BACKUPS_QUERY_KEY });
    },
  });

  const importJsonMutation = useMutation({
    mutationFn: (payload: unknown) => backupApi.importJson(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries();
    },
  });

  const restoreBackupMutation = useMutation({
    mutationFn: (filename: string) => backupApi.restoreBackup(filename),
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
