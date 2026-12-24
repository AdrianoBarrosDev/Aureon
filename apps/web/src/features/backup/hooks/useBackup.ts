import { useMutation, useQueryClient } from '@tanstack/react-query';
import { backupApi } from '../services/backup-api';

export function useBackup() {
  const queryClient = useQueryClient();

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

  return {
    importJsonMutation,
  };
}
