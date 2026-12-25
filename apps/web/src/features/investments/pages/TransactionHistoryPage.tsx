import { useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
import { Card } from '../../../components/common/Card';
import { LoadingState } from '../../../components/common/LoadingState';
import { Input, Select } from '../../finance/components/modal-styles';
import { EditTransactionModal } from '../components/EditTransactionModal';
import { TransactionHistoryTable } from '../components/TransactionHistoryTable';
import { useInvestmentMutations } from '../hooks/useInvestmentMutations';
import { useAssets, useInvestmentTransactions } from '../hooks/usePortfolio';
import type { InvestmentTransactionType, InvestmentTransactionWithAsset } from '../types';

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

const FiltersBar = styled.div`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.sm};
  align-items: end;

  ${({ theme }) => theme.media.tablet} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  ${({ theme }) => theme.media.mobile} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;

const FilterField = styled.div<{ $fullMobile?: boolean }>`
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;

  ${({ theme }) => theme.media.mobile} {
    ${({ $fullMobile }) => ($fullMobile ? 'grid-column: 1 / -1;' : '')}
  }
`;

const FilterLabel = styled.label`
  font-size: 0.75rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

export function TransactionHistoryPage() {
  const [assetId, setAssetId] = useState('');
  const [transactionType, setTransactionType] = useState<'' | InvestmentTransactionType>('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [editingTx, setEditingTx] = useState<InvestmentTransactionWithAsset | null>(null);

  const assetsQuery = useAssets();
  const txQuery = useInvestmentTransactions({
    assetId: assetId || undefined,
    transactionType: transactionType || undefined,
    startDate: startDate || undefined,
    endDate: endDate || undefined,
  });
  const mutations = useInvestmentMutations();

  const handleDelete = async (id: string) => {
    if (!window.confirm('Deseja excluir esta operação? A posição do ativo será recalculada.')) {
      return;
    }
    setDeleteError(null);
    try {
      await mutations.deleteTransaction.mutateAsync(id);
    } catch (err) {
      setDeleteError(
        err instanceof Error
          ? err.message
          : 'Não foi possível excluir a operação (verifique se há vendas dependentes).',
      );
    }
  };

  return (
    <PageWrapper>
      <PageHeader>
        <TitleBlock>
          <Title>Histórico de Operações</Title>
          <Subtitle>Todas as compras e vendas registradas na carteira.</Subtitle>
        </TitleBlock>

        <Link to="/stocks" style={{ textDecoration: 'none' }}>
          <Button variant="secondary" size="sm">
            <ArrowLeft size={16} /> Voltar para Ações
          </Button>
        </Link>
      </PageHeader>

      <Card title="Filtros">
        <FiltersBar>
          <FilterField $fullMobile>
            <FilterLabel htmlFor="history-filter-asset">Ativo</FilterLabel>
            <Select
              id="history-filter-asset"
              value={assetId}
              onChange={(e) => setAssetId(e.target.value)}
            >
              <option value="">Todos os ativos</option>
              {(assetsQuery.data ?? []).map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.ticker} — {asset.name}
                </option>
              ))}
            </Select>
          </FilterField>

          <FilterField $fullMobile>
            <FilterLabel htmlFor="history-filter-type">Tipo</FilterLabel>
            <Select
              id="history-filter-type"
              value={transactionType}
              onChange={(e) => setTransactionType(e.target.value as '' | InvestmentTransactionType)}
            >
              <option value="">Todas as operações</option>
              <option value="buy">Compras</option>
              <option value="sell">Vendas</option>
            </Select>
          </FilterField>

          <FilterField>
            <FilterLabel htmlFor="history-filter-start">Data inicial</FilterLabel>
            <Input
              id="history-filter-start"
              type="date"
              aria-label="Data inicial"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
            />
          </FilterField>

          <FilterField>
            <FilterLabel htmlFor="history-filter-end">Data final</FilterLabel>
            <Input
              id="history-filter-end"
              type="date"
              aria-label="Data final"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
            />
          </FilterField>
        </FiltersBar>
      </Card>

      {deleteError && (
        <div style={{ color: '#EF4444', fontSize: '0.875rem', fontWeight: 500 }}>{deleteError}</div>
      )}

      <Card title="Operações Registradas">
        {txQuery.isLoading ? (
          <LoadingState message="Carregando histórico de operações..." />
        ) : (
          <TransactionHistoryTable
            transactions={txQuery.data ?? []}
            isDeleting={mutations.deleteTransaction.isPending}
            onEdit={setEditingTx}
            onDelete={handleDelete}
          />
        )}
      </Card>

      <EditTransactionModal
        isOpen={Boolean(editingTx)}
        transaction={editingTx}
        isSubmitting={mutations.updateTransaction.isPending}
        onClose={() => setEditingTx(null)}
        onSubmit={async (id, payload) => {
          await mutations.updateTransaction.mutateAsync({ id, payload });
        }}
      />
    </PageWrapper>
  );
}
