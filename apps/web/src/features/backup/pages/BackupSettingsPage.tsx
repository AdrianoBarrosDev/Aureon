import { useState } from 'react';
import { AlertCircle, CheckCircle2, KeyRound, Tags, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
import { Card } from '../../../components/common/Card';
import { useAuth } from '../../auth/hooks/useAuth';
import { BackupList } from '../components/BackupList';
import { CreateBackupCard } from '../components/CreateBackupCard';
import { JsonExportImportCard } from '../components/JsonExportImportCard';
import { RestoreModal } from '../components/RestoreModal';
import { SystemSettingsCard } from '../components/SystemSettingsCard';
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

const ShortcutsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: ${({ theme }) => theme.spacing.lg};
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
  const { user, refreshMe } = useAuth();
  const isAdmin = user?.role === 'admin';

  const {
    backupsQuery,
    createBackupMutation,
    importJsonMutation,
    restoreBackupMutation,
  } = useBackup(isAdmin);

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

  const handleImportJson = async (payload: unknown, currentPassword: string) => {
    setFeedback(null);
    try {
      const result = await importJsonMutation.mutateAsync({ payload, currentPassword });
      setFeedback({
        variant: 'success',
        message: `Importação concluída: ${result.imported.incomes} receitas, ${result.imported.expenses} despesas, ${result.imported.creditCards} cartões e ${result.imported.assets} ativos restaurados.`,
      });
      return result;
    } catch (error) {
      setFeedback({
        variant: 'error',
        message: error instanceof Error ? error.message : 'Erro ao importar arquivo JSON.',
      });
      throw error;
    }
  };

  const handleConfirmRestore = async (filename: string, currentPassword: string) => {
    setFeedback(null);
    try {
      const result = await restoreBackupMutation.mutateAsync({ filename, currentPassword });
      setRestoreTarget(null);
      setFeedback({
        variant: 'success',
        message: `Banco restaurado a partir de '${result.restoredFrom}'. Backup preventivo salvo em '${result.safetyBackup}'.`,
      });
      await refreshMe();
    } catch (error) {
      setFeedback({
        variant: 'error',
        message: error instanceof Error ? error.message : 'Erro ao restaurar backup.',
      });
      throw error;
    }
  };

  return (
    <PageWrapper>
      <Header>
        <Title>Ajustes</Title>
        <Subtitle>
          Gerencie sua conta, categorias financeiras, portabilidade JSON
          {isAdmin ? ', configurações do sistema e backups físicos do SQLite.' : ' da sua conta.'}
        </Subtitle>
      </Header>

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

      <ShortcutsGrid>
        <Card
          title="Minha Conta & Senha"
          subtitle="Atualize seu nome, e-mail e altere a senha de acesso da sua conta."
        >
          <SettingsRow>
            <SettingsHint>
              Conectado como <strong>@{user?.username}</strong>.
            </SettingsHint>
            <Button type="button" onClick={() => navigate('/settings/account')}>
              <KeyRound size={16} />
              Minha Conta & Senha
            </Button>
          </SettingsRow>
        </Card>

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

        {isAdmin && (
          <Card
            title="Gerenciar Usuários"
            subtitle="Crie novas contas, altere papéis, redefina senhas ou desative acessos."
          >
            <SettingsRow>
              <SettingsHint>
                Acesso administrativo para gestão de membros e administradores do sistema.
              </SettingsHint>
              <Button type="button" onClick={() => navigate('/settings/users')}>
                <Users size={16} />
                Gerenciar Usuários
              </Button>
            </SettingsRow>
          </Card>
        )}
      </ShortcutsGrid>

      {isAdmin && <SystemSettingsCard onFeedback={setFeedback} />}

      {isAdmin && (
        <>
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
        </>
      )}

      <JsonExportImportCard
        isImporting={importJsonMutation.isPending}
        onImportJson={handleImportJson}
      />

      {isAdmin && (
        <RestoreModal
          backup={restoreTarget}
          isRestoring={restoreBackupMutation.isPending}
          onClose={() => setRestoreTarget(null)}
          onConfirmRestore={handleConfirmRestore}
        />
      )}
    </PageWrapper>
  );
}
