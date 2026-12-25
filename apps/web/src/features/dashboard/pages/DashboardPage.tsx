import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Eye,
  EyeOff,
  Plus,
  TrendingUp,
} from 'lucide-react';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
import { Card } from '../../../components/common/Card';
import { LoadingState } from '../../../components/common/LoadingState';
import { useAuth } from '../../auth/hooks/useAuth';
import { CreditCardVisual } from '../../credit-cards/components/CreditCardVisual';
import {
  useCreditCardAlerts,
  useCreditCardMutations,
  useCreditCards,
} from '../../credit-cards/hooks/useCreditCards';
import { AssetAllocationChart } from '../components/AssetAllocationChart';
import { DashboardKpiCards } from '../components/DashboardKpiCards';
import { MonthlyOperationalSummary } from '../components/MonthlyOperationalSummary';
import { PatrimonyEvolutionChart } from '../components/PatrimonyEvolutionChart';
import { TopAssetsWidget } from '../components/TopAssetsWidget';
import { UpcomingEventsWidget } from '../components/UpcomingEventsWidget';
import { useDashboardEvents, useDashboardEvolution } from '../hooks/useDashboardEvolution';
import { useDashboardSummary } from '../hooks/useDashboardSummary';
import type { DashboardPeriod } from '../types';
import { formatCentsToBRL } from '../utils/formatters';

const PRIVACY_STORAGE_KEY_PREFIX = 'aureon:dashboard:privacy-mode';

function getPrivacyStorageKey(userId: string): string {
  return `${PRIVACY_STORAGE_KEY_PREFIX}:${userId}`;
}

function readPrivacyMode(storageKey: string): boolean {
  try {
    return window.localStorage.getItem(storageKey) === 'true';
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

const PageHeader = styled.header`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.md};

  ${({ theme }) => theme.media.mobile} {
    & > button {
      width: 100%;
    }
  }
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

const AlertBanner = styled.div<{ $overdue: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
  padding: 14px 18px;
  border-radius: ${({ theme }) => theme.radii.lg};
  background-color: ${({ theme, $overdue }) =>
    $overdue ? theme.colors.expenseSoft : theme.colors.warningSoft};
  border: 1px solid
    ${({ theme, $overdue }) => ($overdue ? theme.colors.expense : theme.colors.warning)};
  color: ${({ theme }) => theme.colors.textPrimary};

  ${({ theme }) => theme.media.mobile} {
    padding: 12px 14px;
    border-radius: ${({ theme }) => theme.radii.md};
  }
`;

const AlertMessage = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  font-size: 0.9375rem;
  font-weight: 600;
  min-width: 0;
  flex: 1 1 220px;

  svg {
    flex-shrink: 0;
    margin-top: 2px;
  }

  ${({ theme }) => theme.media.mobile} {
    font-size: 0.875rem;
  }
`;

const AlertActions = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;

  ${({ theme }) => theme.media.mobile} {
    width: 100%;

    & > button {
      flex: 1;
    }
  }
`;

const BentoGrid = styled.div`
  display: grid;
  grid-template-columns: 320px minmax(0, 1.7fr) 320px;
  gap: ${({ theme }) => theme.spacing.lg};
  align-items: start;

  @media (max-width: 1280px) {
    grid-template-columns: 300px minmax(0, 1fr);
  }

  ${({ theme }) => theme.media.tablet} {
    grid-template-columns: 1fr;
  }

  ${({ theme }) => theme.media.mobile} {
    grid-template-columns: 1fr;
    gap: ${({ theme }) => theme.spacing.md};
  }
`;

const ColumnStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};
  min-width: 0;

  ${({ theme }) => theme.media.mobile} {
    display: contents;
  }
`;

const RightColumnStack = styled(ColumnStack)`
  @media (max-width: 1280px) {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  ${({ theme }) => theme.media.tablet} {
    grid-template-columns: 1fr;
  }

  ${({ theme }) => theme.media.mobile} {
    display: contents;
  }
`;

const MobileOrderSlot = styled.div<{ $order: number }>`
  min-width: 0;

  ${({ theme }) => theme.media.mobile} {
    order: ${({ $order }) => $order};
  }
`;

const CardCarouselHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 10px;
`;

const SectionLabel = styled.h2`
  font-size: 1rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const CarouselNav = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const CircleNavBtn = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 50%;
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surface};
  color: ${({ theme }) => theme.colors.textPrimary};
  cursor: pointer;

  ${({ theme }) => theme.media.tabletDown} {
    width: 40px;
    height: 40px;
  }

  &:hover {
    background-color: ${({ theme }) => theme.colors.surfaceElevated};
  }
`;

const EmptyCardBox = styled.button`
  width: 100%;
  min-height: 180px;
  border-radius: 20px;
  border: 2px dashed ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surface};
  color: ${({ theme }) => theme.colors.textSecondary};
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;

  &:hover {
    border-color: ${({ theme }) => theme.colors.primary};
    color: ${({ theme }) => theme.colors.primary};
  }
`;

const QuickActionsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
`;

const QuickActionBtn = styled.button`
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  min-height: 44px;
  border-radius: ${({ theme }) => theme.radii.md};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  color: ${({ theme }) => theme.colors.primary};
  font-size: 0.8125rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;

  &:hover {
    background-color: ${({ theme }) => theme.colors.accentSoft};
    border-color: ${({ theme }) => theme.colors.accent};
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
  const navigate = useNavigate();
  const { user } = useAuth();
  const [period, setPeriod] = useState<DashboardPeriod>('6m');
  const [cardIndex, setCardIndex] = useState(0);
  const privacyStorageKey = user?.id ? getPrivacyStorageKey(user.id) : null;
  const [privacyState, setPrivacyState] = useState<{
    key: string | null;
    value: boolean;
  }>(() => ({
    key: privacyStorageKey,
    value: privacyStorageKey ? readPrivacyMode(privacyStorageKey) : false,
  }));

  const privacyMode =
    privacyState.key === privacyStorageKey
      ? privacyState.value
      : privacyStorageKey
        ? readPrivacyMode(privacyStorageKey)
        : false;

  const handleTogglePrivacyMode = () => {
    const nextValue = !privacyMode;
    setPrivacyState({ key: privacyStorageKey, value: nextValue });
    if (privacyStorageKey) {
      try {
        window.localStorage.setItem(privacyStorageKey, String(nextValue));
      } catch {
        // Ignora erro de storage em ambientes restritos
      }
    }
  };

  const summaryQuery = useDashboardSummary();
  const evolutionQuery = useDashboardEvolution(period);
  const eventsQuery = useDashboardEvents();
  const cardsQuery = useCreditCards();
  const alertsQuery = useCreditCardAlerts();
  const { payInvoice } = useCreditCardMutations();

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
  const cards = cardsQuery.data?.cards ?? [];
  const activeCard = cards.length > 0 ? cards[cardIndex % cards.length] : null;
  const alerts = alertsQuery.data ?? [];
  const topAlert = alerts[0] ?? null;

  return (
    <PageWrapper>
      <PageHeader>
        <TitleBlock>
          <Title>Dashboard</Title>
          <Subtitle>Visão consolidada do patrimônio, cartões, fluxo de caixa e dividendos</Subtitle>
        </TitleBlock>

        <Button
          variant="secondary"
          onClick={handleTogglePrivacyMode}
          aria-pressed={privacyMode}
        >
          {privacyMode ? <Eye size={16} /> : <EyeOff size={16} />}
          {privacyMode ? 'Mostrar valores' : 'Ocultar valores'}
        </Button>
      </PageHeader>

      {topAlert && (
        <AlertBanner $overdue={topAlert.alert_status === 'overdue'}>
          <AlertMessage>
            <AlertTriangle size={18} />
            <span>
              {topAlert.alert_status === 'overdue'
                ? `Atenção: Fatura ${topAlert.competence_month} do ${topAlert.card_name} vencida há ${Math.abs(topAlert.days_until_due)} dia(s) — ${formatCentsToBRL(topAlert.total_cents)}`
                : `Lembrete: Fatura ${topAlert.competence_month} do ${topAlert.card_name} ${topAlert.days_until_due === 0 ? 'vence hoje' : `vence em ${topAlert.days_until_due} dia(s)`} — ${formatCentsToBRL(topAlert.total_cents)}`}
              {alerts.length > 1 ? ` (+${alerts.length - 1} alerta)` : ''}
            </span>
          </AlertMessage>
          <AlertActions>
            <Button size="sm" variant="secondary" onClick={() => navigate('/cards')}>
              Ver faturas
            </Button>
            <Button
              size="sm"
              disabled={payInvoice.isPending}
              onClick={() => {
                void payInvoice.mutateAsync({
                  id: topAlert.credit_card_id,
                  month: topAlert.competence_month,
                });
              }}
            >
              Marcar como paga
            </Button>
          </AlertActions>
        </AlertBanner>
      )}

      <BentoGrid>
        <ColumnStack>
          <MobileOrderSlot $order={3}>
            <CardCarouselHeader>
              <SectionLabel>Meus Cartões</SectionLabel>
              {cards.length > 1 && (
                <CarouselNav>
                  <CircleNavBtn
                    type="button"
                    aria-label="Cartão anterior"
                    onClick={() => setCardIndex((prev) => (prev - 1 + cards.length) % cards.length)}
                  >
                    <ChevronLeft size={16} />
                  </CircleNavBtn>
                  <CircleNavBtn
                    type="button"
                    aria-label="Próximo cartão"
                    onClick={() => setCardIndex((prev) => (prev + 1) % cards.length)}
                  >
                    <ChevronRight size={16} />
                  </CircleNavBtn>
                </CarouselNav>
              )}
            </CardCarouselHeader>

            {activeCard ? (
              <CreditCardVisual
                card={activeCard}
                privacyMode={privacyMode}
                isPaying={payInvoice.isPending}
                onSelect={() => navigate('/cards')}
                onPayInvoice={() => {
                  void payInvoice.mutateAsync({
                    id: activeCard.id,
                    month: activeCard.current_invoice.competence_month,
                  });
                }}
              />
            ) : (
              <EmptyCardBox type="button" onClick={() => navigate('/cards')}>
                <Plus size={22} />
                <span>Cadastrar Cartão de Crédito</span>
              </EmptyCardBox>
            )}
          </MobileOrderSlot>

          <MobileOrderSlot $order={2}>
            <Card title="Ações Rápidas">
              <QuickActionsGrid>
                <QuickActionBtn type="button" onClick={() => navigate('/finances')}>
                  <ArrowDownCircle size={16} />
                  <span>Nova Despesa</span>
                </QuickActionBtn>
                <QuickActionBtn type="button" onClick={() => navigate('/finances')}>
                  <ArrowUpCircle size={16} />
                  <span>Nova Receita</span>
                </QuickActionBtn>
                <QuickActionBtn type="button" onClick={() => navigate('/cards')}>
                  <CreditCard size={16} />
                  <span>Cartões</span>
                </QuickActionBtn>
                <QuickActionBtn type="button" onClick={() => navigate('/investments')}>
                  <TrendingUp size={16} />
                  <span>Investir</span>
                </QuickActionBtn>
              </QuickActionsGrid>
            </Card>
          </MobileOrderSlot>

          <MobileOrderSlot $order={5}>
            <MonthlyOperationalSummary
              monthly={summary.monthly_operational}
              privacyMode={privacyMode}
            />
          </MobileOrderSlot>
        </ColumnStack>

        <ColumnStack>
          <MobileOrderSlot $order={1}>
            <DashboardKpiCards summary={summary} privacyMode={privacyMode} />
          </MobileOrderSlot>

          <MobileOrderSlot $order={4}>
            <PatrimonyEvolutionChart
              evolution={evolutionQuery.data}
              period={period}
              onPeriodChange={setPeriod}
              privacyMode={privacyMode}
              isLoading={evolutionQuery.isLoading}
            />
          </MobileOrderSlot>

          <MobileOrderSlot $order={6}>
            <UpcomingEventsWidget
              events={eventsQuery.data?.events ?? []}
              privacyMode={privacyMode}
            />
          </MobileOrderSlot>
        </ColumnStack>

        <RightColumnStack>
          <MobileOrderSlot $order={7}>
            <AssetAllocationChart allocation={summary.allocation} privacyMode={privacyMode} />
          </MobileOrderSlot>
          <MobileOrderSlot $order={8}>
            <TopAssetsWidget assets={summary.top_assets} privacyMode={privacyMode} />
          </MobileOrderSlot>
        </RightColumnStack>
      </BentoGrid>
    </PageWrapper>
  );
}
