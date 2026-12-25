import { ArrowLeft, Users } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
import { Card } from '../../../components/common/Card';
import { LoadingState } from '../../../components/common/LoadingState';
import { FamilyOnboardingView } from '../components/FamilyOnboardingView';
import { useFamilyInfo } from '../hooks/useFamily';

const PageWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};

  ${({ theme }) => theme.media.mobile} {
    gap: ${({ theme }) => theme.spacing.md};
  }
`;

const TopBar = styled.div`
  display: flex;
  align-items: center;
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

const AlreadyInFamilyRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};

  p {
    font-size: 0.9375rem;
    color: ${({ theme }) => theme.colors.textSecondary};
  }

  ${({ theme }) => theme.media.mobile} {
    & > button {
      width: 100%;
    }
  }
`;

export function FamilySetupPage() {
  const navigate = useNavigate();
  const familyQuery = useFamilyInfo();

  if (familyQuery.isLoading) {
    return <LoadingState message="Carregando informações da conta família..." />;
  }

  const data = familyQuery.data;

  return (
    <PageWrapper>
      <TopBar>
        <Button variant="ghost" size="sm" onClick={() => void navigate('/settings')}>
          <ArrowLeft size={16} />
          Voltar para Ajustes
        </Button>
      </TopBar>

      <Header>
        <Title>Conta Família</Title>
        <Subtitle>
          Crie um núcleo familiar ou responda a convites recebidos para compartilhar sua visão
          financeira com responsáveis.
        </Subtitle>
      </Header>

      {data?.family ? (
        <Card
          title={data.family.name}
          subtitle={`Você já participa desta família como ${data.myRole === 'responsible' ? 'Responsável' : 'Membro'}.`}
        >
          <AlreadyInFamilyRow>
            <p>
              Acesse o painel da família para visualizar os participantes
              {data.myRole === 'responsible'
                ? ', acompanhar os dados consolidados e gerenciar convites.'
                : ' ou gerenciar sua participação.'}
            </p>
            <Button type="button" onClick={() => void navigate('/family')}>
              <Users size={16} />
              Abrir Painel da Família
            </Button>
          </AlreadyInFamilyRow>
        </Card>
      ) : (
        <FamilyOnboardingView pendingInvites={data?.pendingInvitesReceived ?? []} />
      )}
    </PageWrapper>
  );
}
