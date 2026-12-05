import { useEffect, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
import { LoadingState } from '../../../components/common/LoadingState';
import { AssetAllocationChart } from '../components/AssetAllocationChart';
import { DashboardKpiCards } from '../components/DashboardKpiCards';
import { MonthlyOperationalSummary } from '../components/MonthlyOperationalSummary';
import { PatrimonyEvolutionChart } from '../components/PatrimonyEvolutionChart';
import { TopAssetsWidget } from '../components/TopAssetsWidget';
import { UpcomingEventsWidget } from '../components/UpcomingEventsWidget';
import { useDashboardEvents, useDashboardEvolution } from '../hooks/useDashboardEvolution';
import { useDashboardSummary } from '../hooks/useDashboardSummary';
import type { DashboardPeriod } from '../types';

const PRIVACY_STORAGE_KEY = 'aureon:dashboard:privacy';

const PageWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};
  min-width: 0;
`;

const PageHeader = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};
`;

const TitleBlock = styled.div`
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

const ChartsGrid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  gap: ${({ theme }) => theme.spacing.lg};

  ${({ theme }) => theme.media.tablet} {
    grid-template-columns: 1fr;
  }

  ${({ theme }) => theme.media.mobile} {
    grid-template-columns: 1fr;
  }
`;

const WidgetsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.lg};

  @media (max-width: 1200px) {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  ${({ theme }) => theme.media.mobile} {
    grid-template-columns: 1fr;
  }
`;

const ErrorBanner = styled.div`
  padding: ${({ theme }) => theme.spacing.md};
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.expenseSoft};
  border: 1px solid ${({ theme }) => theme.colors.expense};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: 0.9375rem;
`;

export function DashboardPage() {
  const [period, setPeriod] = useState<DashboardPeriod>('6m');
  const [privacyMode, setPrivacyMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(PRIVACY_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(PRIVACY_STORAGE_KEY, String(privacyMode));
    } catch {
      // Ignora erro de storage em ambientes restritos
    }
  }, [privacyMode]);

  const summaryQuery = useDashboardSummary();
  const evolutionQuery = useDashboardEvolution(period);
  const eventsQuery = useDashboardEvents();

  if (summaryQuery.isLoading) {
    return <LoadingState message="Carregando visão consolidada do patrimônio..." />;
  }

  if (summaryQuery.isError || !summaryQuery.data) {
    return (
      <ErrorBanner>
        Não foi possível carregar os dados do dashboard. Tente novamente em instantes.
      </ErrorBanner>
    );
  }

  const summary = summaryQuery.data;

  return (
    <PageWrapper>
      <PageHeader>
        <TitleBlock>
          <Title>Dashboard</Title>
          <Subtitle>Visão consolidada do patrimônio, fluxo de caixa e dividendos</Subtitle>
        </TitleBlock>

        <Button
          variant="secondary"
          onClick={() => setPrivacyMode((prev) => !prev)}
          aria-pressed={privacyMode}
        >
          {privacyMode ? <Eye size={16} /> : <EyeOff size={16} />}
          {privacyMode ? 'Mostrar valores' : 'Ocultar valores'}
        </Button>
      </PageHeader>

      <DashboardKpiCards summary={summary} privacyMode={privacyMode} />

      <ChartsGrid>
        <PatrimonyEvolutionChart
          evolution={evolutionQuery.data}
          period={period}
          onPeriodChange={setPeriod}
          privacyMode={privacyMode}
          isLoading={evolutionQuery.isLoading}
        />

        <AssetAllocationChart allocation={summary.allocation} privacyMode={privacyMode} />
      </ChartsGrid>

      <WidgetsGrid>
        <MonthlyOperationalSummary monthly={summary.monthly_operational} privacyMode={privacyMode} />
        <UpcomingEventsWidget
          events={eventsQuery.data?.events ?? []}
          privacyMode={privacyMode}
        />
        <TopAssetsWidget assets={summary.top_assets} privacyMode={privacyMode} />
      </WidgetsGrid>
    </PageWrapper>
  );
}
