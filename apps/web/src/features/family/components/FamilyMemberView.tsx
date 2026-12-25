import { useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  LayoutDashboard,
  LogOut,
  Shield,
  UserCheck,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
import { Card } from '../../../components/common/Card';
import { ApiClientError } from '../../../services/api-client';
import { useAuth } from '../../auth/hooks/useAuth';
import {
  CloseButton,
  ErrorText,
  ModalBackdrop,
  ModalCard,
  ModalFooter,
  ModalHeader,
  ModalTitle,
} from '../../finance/components/modal-styles';
import { useFamilyMutations } from '../hooks/useFamilyMutations';
import type { FamilyState } from '../types';

export interface FamilyMemberViewProps {
  familyState: FamilyState;
}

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
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};
`;

const TitleGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

const TitleRow = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
`;

const Title = styled.h1`
  font-size: 1.5rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
  display: inline-flex;
  align-items: center;
  gap: 10px;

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

const RoleBadge = styled.span<{ $responsible?: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: ${({ theme }) => theme.radii.pill};
  font-size: 0.75rem;
  font-weight: 700;
  background-color: ${({ theme, $responsible }) =>
    $responsible ? theme.colors.accentSoft : theme.colors.surfaceElevated};
  color: ${({ theme, $responsible }) =>
    $responsible ? theme.colors.primary : theme.colors.textSecondary};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const InfoNotice = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 14px 16px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  line-height: 1.5;

  svg {
    flex-shrink: 0;
    color: ${({ theme }) => theme.colors.primary};
    margin-top: 2px;
  }
`;

const MembersGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
  gap: 12px;
`;

const MemberCard = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 14px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const MemberIdentity = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;

  strong {
    font-size: 0.9375rem;
    color: ${({ theme }) => theme.colors.textPrimary};
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  span {
    font-size: 0.8125rem;
    color: ${({ theme }) => theme.colors.textSecondary};
  }
`;

const ShortcutsRow = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;

  ${({ theme }) => theme.media.mobile} {
    & > button {
      width: 100%;
    }
  }
`;

const DangerRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};

  p {
    font-size: 0.875rem;
    color: ${({ theme }) => theme.colors.textSecondary};
    flex: 1 1 260px;
  }

  ${({ theme }) => theme.media.mobile} {
    & > button {
      width: 100%;
    }
  }
`;

const WarningBox = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: ${({ theme }) => theme.colors.warningSoft};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: 0.875rem;
  line-height: 1.45;
  margin-bottom: 14px;

  svg {
    flex-shrink: 0;
    color: ${({ theme }) => theme.colors.warning};
    margin-top: 2px;
  }
`;

export function FamilyMemberView({ familyState }: FamilyMemberViewProps) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { leaveFamily } = useFamilyMutations();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);

  const family = familyState.family!;

  const handleLeave = async () => {
    setLeaveError(null);
    try {
      await leaveFamily.mutateAsync();
      setConfirmOpen(false);
      void navigate('/settings', { replace: true });
    } catch (error) {
      setLeaveError(
        error instanceof ApiClientError ? error.message : 'Não foi possível sair da família.',
      );
    }
  };

  return (
    <PageWrapper>
      <Header>
        <TitleGroup>
          <TitleRow>
            <Title>
              <Users size={24} />
              {family.name}
            </Title>
            <RoleBadge>
              <UserCheck size={13} />
              Membro
            </RoleBadge>
          </TitleRow>
          <Subtitle>Informações básicas do seu grupo familiar.</Subtitle>
        </TitleGroup>
      </Header>

      <InfoNotice>
        <AlertCircle size={18} />
        <span>
          Você visualiza apenas os seus próprios gastos e dados nas demais abas; os{' '}
          <strong>Responsáveis</strong> da família têm acesso somente leitura aos dados consolidados
          do grupo.
        </span>
      </InfoNotice>

      <Card
        title="Participantes da Família"
        subtitle={`${familyState.members.length} integrante(s) vinculados`}
      >
        <MembersGrid>
          {familyState.members.map((member) => (
            <MemberCard key={member.id}>
              <MemberIdentity>
                <strong>
                  {member.name} {member.user_id === user?.id ? '(Você)' : ''}
                </strong>
                <span>@{member.username}</span>
              </MemberIdentity>
              <RoleBadge $responsible={member.role === 'responsible'}>
                {member.role === 'responsible' ? <Shield size={12} /> : <UserCheck size={12} />}
                {member.role === 'responsible' ? 'Responsável' : 'Membro'}
              </RoleBadge>
            </MemberCard>
          ))}
        </MembersGrid>
      </Card>

      <Card title="Atalhos Pessoais" subtitle="Continue gerenciando seus próprios lançamentos.">
        <ShortcutsRow>
          <Button type="button" variant="secondary" onClick={() => void navigate('/')}>
            <LayoutDashboard size={16} />
            Ir para Meu Dashboard
          </Button>
          <Button type="button" variant="secondary" onClick={() => void navigate('/finances')}>
            <Wallet size={16} />
            Ir para Minhas Finanças
          </Button>
        </ShortcutsRow>
      </Card>

      <Card title="Sair da Família">
        <DangerRow>
          <p>
            Ao sair da família, os responsáveis deixam imediatamente de visualizar seus dados
            financeiros. Todos os seus lançamentos, cartões e investimentos permanecem intactos na
            sua conta pessoal.
          </p>
          <Button
            type="button"
            variant="danger"
            onClick={() => {
              setLeaveError(null);
              setConfirmOpen(true);
            }}
          >
            <LogOut size={16} />
            Sair da Família
          </Button>
        </DangerRow>
      </Card>

      {confirmOpen && (
        <ModalBackdrop onClick={() => setConfirmOpen(false)}>
          <ModalCard onClick={(e) => e.stopPropagation()}>
            <ModalHeader>
              <ModalTitle>Sair de {family.name}?</ModalTitle>
              <CloseButton aria-label="Fechar modal" onClick={() => setConfirmOpen(false)}>
                <X size={20} />
              </CloseButton>
            </ModalHeader>

            <WarningBox>
              <AlertTriangle size={18} />
              <span>
                Você será desvinculado desta família e o botão <strong>Família</strong> deixará de
                aparecer no menu lateral. Seus dados financeiros pessoais não serão afetados.
              </span>
            </WarningBox>

            {leaveError && <ErrorText>{leaveError}</ErrorText>}

            <ModalFooter>
              <Button type="button" variant="secondary" onClick={() => setConfirmOpen(false)}>
                Cancelar
              </Button>
              <Button
                type="button"
                variant="danger"
                disabled={leaveFamily.isPending}
                onClick={() => void handleLeave()}
              >
                <LogOut size={15} />
                {leaveFamily.isPending ? 'Saindo...' : 'Confirmar Saída'}
              </Button>
            </ModalFooter>
          </ModalCard>
        </ModalBackdrop>
      )}
    </PageWrapper>
  );
}
