import { useState } from 'react';
import { Plus } from 'lucide-react';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
import { Card } from '../../../components/common/Card';
import { LoadingState } from '../../../components/common/LoadingState';
import { useAssets, usePortfolio } from '../../investments/hooks/usePortfolio';
import { DividendModal } from '../components/DividendModal';
import { DividendsHistoryTable } from '../components/DividendsHistoryTable';
import { DividendsSummaryCards } from '../components/DividendsSummaryCards';
import { PassiveIncomeChart } from '../components/PassiveIncomeChart';
import { UpcomingDividendsList } from '../components/UpcomingDividendsList';
import { useDividendMutations } from '../hooks/useDividendMutations';
import { useDividendsList, useUpcomingDividends } from '../hooks/useDividends';
import type {
  CreateDividendPayload,
  DividendPaymentStatus,
  DividendWithAsset,
} from '../types';

const PageWrapper = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};

  ${({ theme }) => theme.media.mobile} {
    gap: ${({ theme }) => theme.spacing.md};
  }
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

const HeaderActions = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm};

  ${({ theme }) => theme.media.mobile} {
    width: 100%;
    display: grid;
    grid-template-columns: minmax(110px, 0.85fr) 1.15fr;

    & > button {
      width: 100%;
    }
  }
`;

const YearSelect = styled.select`
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  color: ${({ theme }) => theme.colors.textPrimary};
  padding: 8px 12px;
  font-size: 0.875rem;
  font-weight: 500;

  ${({ theme }) => theme.media.tabletDown} {
    min-height: 44px;
    font-size: 1rem;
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

export function DividendsPage() {
  const currentYear = new Date().getUTCFullYear();
  const todayIso = new Date().toISOString().slice(0, 10);

  const [selectedYear, setSelectedYear] = useState<number>(currentYear);
  const [statusFilter, setStatusFilter] = useState<DividendPaymentStatus | 'all'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingDividend, setEditingDividend] = useState<DividendWithAsset | null>(null);
  const [confirmingId, setConfirmingId] = useState<string | null>(null);

  const upcomingQuery = useUpcomingDividends(todayIso, selectedYear);
  const listQuery = useDividendsList({
    year: selectedYear,
    paymentStatus: statusFilter === 'all' ? undefined : statusFilter,
  });
  const assetsQuery = useAssets();
  const portfolioQuery = usePortfolio();
  const mutations = useDividendMutations();

  const years = [currentYear - 2, currentYear - 1, currentYear, currentYear + 1];

  const handleOpenCreate = () => {
    setEditingDividend(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (dividend: DividendWithAsset) => {
    setEditingDividend(dividend);
    setModalOpen(true);
  };

  const handleModalSubmit = async (payload: CreateDividendPayload) => {
    if (editingDividend) {
      await mutations.updateDividend.mutateAsync({
        id: editingDividend.id,
        payload,
      });
    } else {
      await mutations.createDividend.mutateAsync(payload);
    }
  };

  const handleConfirmPayment = async (dividend: DividendWithAsset) => {
    setConfirmingId(dividend.id);
    try {
      await mutations.updateDividendStatus.mutateAsync({
        id: dividend.id,
        payload: {
          payment_status: 'paid',
          payment_date: dividend.payment_date || todayIso,
        },
      });
    } finally {
      setConfirmingId(null);
    }
  };

  const handleDelete = async (dividend: DividendWithAsset) => {
    const confirmed = window.confirm(
      `Deseja excluir o provento de ${dividend.ticker} (${dividend.payment_status === 'paid' ? 'o crédito em caixa também será estornado' : 'previsto'})?`,
    );
    if (!confirmed) return;
    await mutations.deleteDividend.mutateAsync(dividend.id);
  };

  const isLoading = upcomingQuery.isLoading || listQuery.isLoading;
  const hasError = upcomingQuery.isError || listQuery.isError;

  return (
    <PageWrapper>
      <PageHeader>
        <TitleBlock>
          <Title>Dividendos e Proventos</Title>
          <Subtitle>
            Acompanhe renda passiva recebida, próximos pagamentos previstos e histórico anual.
          </Subtitle>
        </TitleBlock>

        <HeaderActions>
          <YearSelect
            aria-label="Selecionar ano"
            value={selectedYear}
            onChange={(e) => setSelectedYear(Number(e.target.value))}
          >
            {years.map((yr) => (
              <option key={yr} value={yr}>
                Ano {yr}
              </option>
            ))}
          </YearSelect>

          <Button onClick={handleOpenCreate}>
            <Plus size={16} />
            Novo Provento
          </Button>
        </HeaderActions>
      </PageHeader>

      {hasError && (
        <ErrorBanner>
          Não foi possível carregar os dados de proventos. Verifique a conexão com a API.
        </ErrorBanner>
      )}

      {isLoading ? (
        <Card>
          <LoadingState message="Carregando proventos e métricas de renda passiva..." />
        </Card>
      ) : (
        <>
          {upcomingQuery.data?.metrics && (
            <>
              <DividendsSummaryCards metrics={upcomingQuery.data.metrics} />
              <PassiveIncomeChart
                year={selectedYear}
                data={upcomingQuery.data.metrics.monthly_breakdown}
              />
            </>
          )}

          <UpcomingDividendsList
            dividends={upcomingQuery.data?.dividends ?? []}
            onConfirmPayment={handleConfirmPayment}
            onEdit={handleOpenEdit}
            onDelete={handleDelete}
            confirmingId={confirmingId}
          />

          <DividendsHistoryTable
            dividends={listQuery.data ?? []}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            onEdit={handleOpenEdit}
            onDelete={handleDelete}
          />
        </>
      )}

      <DividendModal
        open={modalOpen}
        assets={assetsQuery.data ?? []}
        positions={portfolioQuery.data?.positions ?? []}
        editingDividend={editingDividend}
        onClose={() => setModalOpen(false)}
        onSubmit={handleModalSubmit}
      />
    </PageWrapper>
  );
}
