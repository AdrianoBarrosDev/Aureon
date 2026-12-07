import { useState } from 'react';
import { AlertCircle, CheckCircle2, Tags } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
import { Card } from '../../../components/common/Card';
import { BackupList } from '../components/BackupList';
import { CreateBackupCard } from '../components/CreateBackupCard';
import { JsonExportImportCard } from '../components/JsonExportImportCard';
import { RestoreModal } from '../components/RestoreModal';
import { useBackup } from '../hooks/useBackup';
import type { BackupInfo } from '../types';

const PageWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};
`;

const Header = styled.header`
  display: flex;
  flex-direction: column;
  gap: 4px;
`;

const Title = styled.h1`
  font-size: 1.5rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const Subtitle = styled.p`
  font-size: 0.9375rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const Banner = styled.div<{ $variant: 'success' | 'error' }>`
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 12px 16px;
  border-radius: ${({ theme }) => theme.radii.md};
  font-size: 0.9375rem;
  background-color: ${({ theme, $variant }) =>
    $variant === 'success' ? theme.colors.incomeSoft : theme.colors.expenseSoft};
  color: ${({ theme, $variant }) =>
    $variant === 'success' ? theme.colors.income : theme.colors.expense};
  border: 1px solid
    ${({ theme, $variant }) =>
      $variant === 'success' ? theme.colors.income : theme.colors.expense};
`;

const SettingsRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};
`;

const SettingsHint = styled.p`
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

export function BackupSettingsPage() {
  const navigate = useNavigate();
  const {
    backupsQuery,
    createBackupMutation,
    importJsonMutation,
    restoreBackupMutation,
  } = useBackup();

  const [restoreTarget, setRestoreTarget] = useState<BackupInfo | null>(null);
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

  const handleCreateBackup = async () => {
    setFeedback(null);
    try {
      const created = await createBackupMutation.mutateAsync();
      setFeedback({
        variant: 'success',
        message: `Backup '${created.filename}' criado com sucesso.`,
      });
    } catch (error) {
      setFeedback({
        variant: 'error',
        message: error instanceof Error ? error.message : 'Erro ao criar backup físico.',
      });
    }
  };

  const handleImportJson = async (payload: unknown) => {
    setFeedback(null);
    try {
      const result = await importJsonMutation.mutateAsync(payload);
      setFeedback({
        variant: 'success',
        message: `Importação concluída: ${result.imported.incomes} receitas, ${result.imported.expenses} despesas e ${result.imported.assets} ativos restaurados.`,
      });
    } catch (error) {
      setFeedback({
        variant: 'error',
        message: error instanceof Error ? error.message : 'Erro ao importar arquivo JSON.',
      });
    }
  };

  const handleConfirmRestore = async (filename: string) => {
    setFeedback(null);
    try {
      const result = await restoreBackupMutation.mutateAsync(filename);
      setRestoreTarget(null);
      setFeedback({
        variant: 'success',
        message: `Banco restaurado a partir de '${result.restoredFrom}'. Backup preventivo salvo em '${result.safetyBackup}'.`,
      });
    } catch (error) {
      setRestoreTarget(null);
      setFeedback({
        variant: 'error',
        message: error instanceof Error ? error.message : 'Erro ao restaurar backup.',
      });
    }
  };

  return (
    <PageWrapper>
      <Header>
        <Title>Ajustes</Title>
        <Subtitle>
          Configure categorias financeiras, gerencie snapshots físicos do SQLite e execute
          importação/exportação em JSON.
        </Subtitle>
      </Header>

      <Card
        title="Categorias Financeiras"
        subtitle="Adicione, renomeie ou exclua categorias de despesas (Finanças e Cartões) e receitas."
      >
        <SettingsRow>
          <SettingsHint>
            As alterações feitas aqui são refletidas automaticamente nas telas de Finanças e Cartões.
          </SettingsHint>
          <Button type="button" onClick={() => navigate('/settings/categories')}>
            <Tags size={16} />
            Editar Categorias
          </Button>
        </SettingsRow>
      </Card>

      {feedback && (
        <Banner $variant={feedback.variant}>
          {feedback.variant === 'success' ? (
            <CheckCircle2 size={18} />
          ) : (
            <AlertCircle size={18} />
          )}
          <span>{feedback.message}</span>
        </Banner>
      )}

      <CreateBackupCard
        lastBackupAt={backupsQuery.data?.lastBackupAt ?? null}
        isCreating={createBackupMutation.isPending}
        onCreateBackup={() => void handleCreateBackup()}
      />

      <BackupList
        backups={backupsQuery.data?.backups ?? []}
        isLoading={backupsQuery.isLoading}
        onSelectRestore={setRestoreTarget}
      />

      <JsonExportImportCard
        isImporting={importJsonMutation.isPending}
        onImportJson={handleImportJson}
      />

      <RestoreModal
        backup={restoreTarget}
        isRestoring={restoreBackupMutation.isPending}
        onClose={() => setRestoreTarget(null)}
        onConfirmRestore={handleConfirmRestore}
      />
    </PageWrapper>
  );
}
