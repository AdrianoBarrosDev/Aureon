import { useState } from 'react';
import { AlertCircle, CheckCircle2, Home, KeyRound, Mail, Tags, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
import { Card } from '../../../components/common/Card';
import { useAuth } from '../../auth/hooks/useAuth';
import { useFamilyInfo } from '../../family/hooks/useFamily';
import { JsonExportImportCard } from '../components/JsonExportImportCard';
import { SystemSettingsCard } from '../components/SystemSettingsCard';
import { useBackup } from '../hooks/useBackup';

const PageWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};

  ${({ theme }) => theme.media.mobile} {
    gap: ${({ theme }) => theme.spacing.md};
  }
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

  ${({ theme }) => theme.media.mobile} {
    font-size: 1.25rem;
  }
`;

const Subtitle = styled.p`
  font-size: 0.9375rem;
  color: ${({ theme }) => theme.colors.textSecondary};

  ${({ theme }) => theme.media.mobile} {
    font-size: 0.875rem;
  }
`;

const Banner = styled.div<{ $variant: 'success' | 'error' }>`
  display: flex;
  align-items: flex-start;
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

  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }
`;

const ShortcutsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(300px, 100%), 1fr));
  gap: ${({ theme }) => theme.spacing.lg};

  ${({ theme }) => theme.media.mobile} {
    gap: ${({ theme }) => theme.spacing.md};
  }
`;

const SettingsRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};

  ${({ theme }) => theme.media.mobile} {
    & > button {
      width: 100%;
    }
  }
`;

const SettingsHint = styled.p`
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const InvitePill = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background-color: ${({ theme }) => theme.colors.accentSoft};
  color: ${({ theme }) => theme.colors.primary};
  font-size: 0.75rem;
  font-weight: 700;
  margin-bottom: 6px;
`;

export function BackupSettingsPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const { importJsonMutation } = useBackup();
  const familyQuery = useFamilyInfo();
  const familyData = familyQuery.data;
  const pendingInvitesCount = familyData?.family
    ? 0
    : (familyData?.pendingInvitesReceived.length ?? 0);

  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'error';
    message: string;
  } | null>(null);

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

  return (
    <PageWrapper>
      <Header>
        <Title>Ajustes</Title>
        <Subtitle>
          Gerencie sua conta, categorias financeiras, portabilidade JSON
          {isAdmin ? ' e configurações do sistema.' : ' da sua conta.'}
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

        <Card
          title="Conta Família"
          subtitle="Compartilhe a visão financeira consolidada com os responsáveis do seu núcleo familiar."
        >
          <SettingsRow>
            <div>
              {!familyData?.family && pendingInvitesCount > 0 && (
                <InvitePill>
                  <Mail size={13} />
                  {pendingInvitesCount} convite(s) pendente(s)
                </InvitePill>
              )}
              <SettingsHint>
                {familyData?.family ? (
                  <>
                    Vinculado a <strong>{familyData.family.name}</strong> (
                    {familyData.myRole === 'responsible' ? 'Responsável' : 'Membro'}).
                  </>
                ) : (
                  'Crie uma conta família para acompanhar os gastos e o patrimônio consolidado com os responsáveis.'
                )}
              </SettingsHint>
            </div>
            {familyData?.family ? (
              <Button type="button" onClick={() => navigate('/family')}>
                <Home size={16} />
                Abrir Família
              </Button>
            ) : (
              <Button type="button" onClick={() => navigate('/settings/family')}>
                <Home size={16} />
                {pendingInvitesCount > 0 ? 'Ver Convites / Criar Família' : 'Criar Família'}
              </Button>
            )}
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

      <JsonExportImportCard
        isImporting={importJsonMutation.isPending}
        onImportJson={handleImportJson}
      />
    </PageWrapper>
  );
}
