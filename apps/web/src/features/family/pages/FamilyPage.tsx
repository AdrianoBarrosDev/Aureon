import { useState } from 'react';
import {
  CreditCard,
  Eye,
  EyeOff,
  LayoutDashboard,
  Shield,
  TrendingUp,
  Users,
  Wallet,
} from 'lucide-react';
import { Navigate } from 'react-router-dom';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
import { LoadingState } from '../../../components/common/LoadingState';
import { useAuth } from '../../auth/hooks/useAuth';
import { FamilyCardsTab } from '../components/FamilyCardsTab';
import { FamilyDashboardTab } from '../components/FamilyDashboardTab';
import { FamilyFinanceTab } from '../components/FamilyFinanceTab';
import { FamilyInvestmentsTab } from '../components/FamilyInvestmentsTab';
import { FamilyMemberView } from '../components/FamilyMemberView';
import { FamilyMembersTab } from '../components/FamilyMembersTab';
import { MemberFilterBar } from '../components/MemberFilterBar';
import { useFamilyInfo } from '../hooks/useFamily';

type FamilyTabKey = 'dashboard' | 'finance' | 'cards' | 'investments' | 'members';

const PRIVACY_KEY_PREFIX = 'aureon:family:privacy-mode';

function readPrivacyMode(userId?: string): boolean {
  if (!userId) return false;
  try {
    return window.localStorage.getItem(`${PRIVACY_KEY_PREFIX}:${userId}`) === 'true';
  } catch {
    return false;
  }
}

const PageWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};
  min-width: 0;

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

  ${({ theme }) => theme.media.mobile} {
    & > button {
      width: 100%;
    }
  }
`;

const TitleBlock = styled.div`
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

const RoleBadge = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: ${({ theme }) => theme.radii.pill};
  font-size: 0.75rem;
  font-weight: 700;
  background-color: ${({ theme }) => theme.colors.accentSoft};
  color: ${({ theme }) => theme.colors.primary};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const TabsBar = styled.nav`
  display: flex;
  align-items: center;
  gap: 6px;
  overflow-x: auto;
  padding: 4px;
  border-radius: ${({ theme }) => theme.radii.lg};
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  -webkit-overflow-scrolling: touch;
`;

const TabButton = styled.button<{ $active: boolean }>`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 10px 16px;
  min-height: 42px;
  border-radius: ${({ theme }) => theme.radii.md};
  border: none;
  background-color: ${({ theme, $active }) => ($active ? theme.colors.primary : 'transparent')};
  color: ${({ theme, $active }) => ($active ? theme.colors.onPrimary : theme.colors.textSecondary)};
  font-size: 0.875rem;
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    color: ${({ theme, $active }) => ($active ? theme.colors.onPrimary : theme.colors.textPrimary)};
    background-color: ${({ theme, $active }) =>
      $active ? theme.colors.primary : theme.colors.surfaceElevated};
  }
`;

const TABS: Array<{ key: FamilyTabKey; label: string; icon: typeof LayoutDashboard }> = [
  { key: 'dashboard', label: 'Visão Geral', icon: LayoutDashboard },
  { key: 'finance', label: 'Gastos & Finanças', icon: Wallet },
  { key: 'cards', label: 'Cartões', icon: CreditCard },
  { key: 'investments', label: 'Investimentos & Proventos', icon: TrendingUp },
  { key: 'members', label: 'Membros & Convites', icon: Users },
];

export function FamilyPage() {
  const { user } = useAuth();
  const familyQuery = useFamilyInfo();
  const [activeTab, setActiveTab] = useState<FamilyTabKey>('dashboard');
  const [selectedMemberId, setSelectedMemberId] = useState<string | undefined>(undefined);
  const [privacyState, setPrivacyState] = useState<{ userId?: string; value: boolean }>(() => ({
    userId: user?.id,
    value: readPrivacyMode(user?.id),
  }));

  const privacyMode =
    privacyState.userId === user?.id ? privacyState.value : readPrivacyMode(user?.id);

  const togglePrivacyMode = () => {
    const next = !privacyMode;
    setPrivacyState({ userId: user?.id, value: next });
    if (user?.id) {
      try {
        window.localStorage.setItem(`${PRIVACY_KEY_PREFIX}:${user.id}`, String(next));
      } catch {
        // Ignore storage errors
      }
    }
  };

  if (familyQuery.isLoading) {
    return <LoadingState message="Carregando painel da família..." />;
  }

  const familyState = familyQuery.data;
  if (!familyState || !familyState.family) {
    return <Navigate to="/settings/family" replace />;
  }

  if (familyState.myRole !== 'responsible') {
    return <FamilyMemberView familyState={familyState} />;
  }

  const effectiveMemberId =
    selectedMemberId && familyState.members.some((m) => m.user_id === selectedMemberId)
      ? selectedMemberId
      : undefined;

  return (
    <PageWrapper>
      <Header>
        <TitleBlock>
          <TitleRow>
            <Title>
              <Users size={24} />
              {familyState.family.name}
            </Title>
            <RoleBadge>
              <Shield size={13} />
              Responsável
            </RoleBadge>
          </TitleRow>
          <Subtitle>
            Visão consolidada somente leitura dos dados financeiros de {familyState.members.length}{' '}
            participante(s).
          </Subtitle>
        </TitleBlock>

        <Button
          type="button"
          variant="secondary"
          aria-pressed={privacyMode}
          onClick={togglePrivacyMode}
        >
          {privacyMode ? <Eye size={16} /> : <EyeOff size={16} />}
          {privacyMode ? 'Mostrar valores' : 'Ocultar valores'}
        </Button>
      </Header>

      <TabsBar aria-label="Abas do painel familiar">
        {TABS.map(({ key, label, icon: Icon }) => (
          <TabButton
            key={key}
            type="button"
            $active={activeTab === key}
            onClick={() => setActiveTab(key)}
          >
            <Icon size={16} />
            <span>{label}</span>
          </TabButton>
        ))}
      </TabsBar>

      {activeTab !== 'members' && (
        <MemberFilterBar
          members={familyState.members}
          selectedMemberId={effectiveMemberId}
          onChange={setSelectedMemberId}
        />
      )}

      {activeTab === 'dashboard' && (
        <FamilyDashboardTab
          memberId={effectiveMemberId}
          privacyMode={privacyMode}
          onSelectMember={setSelectedMemberId}
        />
      )}

      {activeTab === 'finance' && (
        <FamilyFinanceTab
          memberId={effectiveMemberId}
          privacyMode={privacyMode}
          onSelectMember={setSelectedMemberId}
        />
      )}

      {activeTab === 'cards' && (
        <FamilyCardsTab memberId={effectiveMemberId} privacyMode={privacyMode} />
      )}

      {activeTab === 'investments' && (
        <FamilyInvestmentsTab memberId={effectiveMemberId} privacyMode={privacyMode} />
      )}

      {activeTab === 'members' && <FamilyMembersTab familyState={familyState} />}
    </PageWrapper>
  );
}
