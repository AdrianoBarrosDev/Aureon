import { useState } from 'react';
import { History, Plus } from 'lucide-react';
import { Link } from 'react-router-dom';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
import { Card } from '../../../components/common/Card';
import { LoadingState } from '../../../components/common/LoadingState';
import { AssetDetailDrawer } from '../components/AssetDetailDrawer';
import { AssetModal } from '../components/AssetModal';
import { PortfolioSummaryCards } from '../components/PortfolioSummaryCards';
import { PortfolioTable } from '../components/PortfolioTable';
import { TransactionModal } from '../components/TransactionModal';
import { UpdatePriceModal } from '../components/UpdatePriceModal';
import { useInvestmentMutations } from '../hooks/useInvestmentMutations';
import { useAssets, usePortfolio } from '../hooks/usePortfolio';
import type { Asset, CreateAssetPayload, RecordTransactionPayload, UpdatePricePayload } from '../types';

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
    grid-template-columns: repeat(2, minmax(0, 1fr));

    & > :last-child {
      grid-column: 1 / -1;
    }

    & button {
      width: 100%;
    }
  }
`;

const HistoryLink = styled(Link)`
  text-decoration: none;
  display: inline-flex;

  ${({ theme }) => theme.media.mobile} {
    width: 100%;
  }
`;

export function InvestmentsPage() {
  const portfolioQuery = usePortfolio();
  const assetsQuery = useAssets();
  const mutations = useInvestmentMutations();

  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);

  const [txModalOpen, setTxModalOpen] = useState(false);
  const [txDefaultAssetId, setTxDefaultAssetId] = useState<string | null>(null);

  const [priceTarget, setPriceTarget] = useState<{
    assetId: string;
    ticker: string;
    currentPriceCents: number | null;
  } | null>(null);

  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);

  const portfolio = portfolioQuery.data;
  const assets = assetsQuery.data ?? [];

  const handleOpenNewAsset = () => {
    setEditingAsset(null);
    setAssetModalOpen(true);
  };

  const handleOpenNewTx = (assetId?: string) => {
    setTxDefaultAssetId(assetId ?? null);
    setTxModalOpen(true);
  };

  const handleAssetSubmit = async (payload: CreateAssetPayload) => {
    if (editingAsset) {
      await mutations.updateAsset.mutateAsync({ id: editingAsset.id, payload });
    } else {
      await mutations.createAsset.mutateAsync(payload);
    }
  };

  const handleTransactionSubmit = async (payload: RecordTransactionPayload) => {
    await mutations.recordTransaction.mutateAsync(payload);
  };

  const handlePriceSubmit = async (payload: UpdatePricePayload) => {
    if (!priceTarget) return;
    await mutations.updatePrice.mutateAsync({
      assetId: priceTarget.assetId,
      payload,
    });
  };

  const handleDeleteTransaction = async (txId: string) => {
    if (!window.confirm('Deseja excluir esta operação e recalcular a posição do ativo?')) {
      return;
    }
    await mutations.deleteTransaction.mutateAsync(txId);
  };

  return (
    <PageWrapper>
      <PageHeader>
        <TitleBlock>
          <Title>Ações</Title>
          <Subtitle>Gestão de custódia, preço médio, cotações e rentabilidade.</Subtitle>
        </TitleBlock>

        <HeaderActions>
          <HistoryLink to="/stocks/transactions">
            <Button variant="secondary" size="sm">
              <History size={16} /> Histórico
            </Button>
          </HistoryLink>
          <Button variant="secondary" size="sm" onClick={handleOpenNewAsset}>
            <Plus size={16} /> Novo Ativo
          </Button>
          <Button
            size="sm"
            onClick={() => handleOpenNewTx()}
            disabled={assets.length === 0}
          >
            <Plus size={16} /> Nova Operação
          </Button>
        </HeaderActions>
      </PageHeader>

      {portfolioQuery.isLoading || !portfolio ? (
        <LoadingState message="Carregando carteira de investimentos..." />
      ) : (
        <>
          <PortfolioSummaryCards summary={portfolio.summary} />

          <Card title="Posições em Custódia" subtitle="Clique em um ativo para ver histórico e gráfico">
            <PortfolioTable
              positions={portfolio.positions}
              onSelectAsset={(id) => setSelectedAssetId(id)}
              onUpdatePrice={(item) =>
                setPriceTarget({
                  assetId: item.asset.id,
                  ticker: item.asset.ticker,
                  currentPriceCents: item.current_price_cents,
                })
              }
              onNewTransaction={(assetId) => handleOpenNewTx(assetId)}
            />
          </Card>
        </>
      )}

      <AssetDetailDrawer
        assetId={selectedAssetId}
        isDeletingTx={mutations.deleteTransaction.isPending}
        onClose={() => setSelectedAssetId(null)}
        onEditAsset={(asset) => {
          setEditingAsset(asset);
          setAssetModalOpen(true);
        }}
        onDeleteAsset={async (assetId) => {
          await mutations.deleteAsset.mutateAsync(assetId);
        }}
        onUpdatePrice={(assetId, ticker, currentPriceCents) =>
          setPriceTarget({ assetId, ticker, currentPriceCents })
        }
        onNewTransaction={(assetId) => handleOpenNewTx(assetId)}
        onDeleteTransaction={handleDeleteTransaction}
      />

      <AssetModal
        isOpen={assetModalOpen}
        initialData={editingAsset}
        isSubmitting={mutations.createAsset.isPending || mutations.updateAsset.isPending}
        onClose={() => setAssetModalOpen(false)}
        onSubmit={handleAssetSubmit}
      />

      <TransactionModal
        isOpen={txModalOpen}
        assets={assets}
        positions={portfolio?.positions ?? []}
        defaultAssetId={txDefaultAssetId}
        isSubmitting={mutations.recordTransaction.isPending}
        onClose={() => setTxModalOpen(false)}
        onSubmit={handleTransactionSubmit}
      />

      <UpdatePriceModal
        isOpen={Boolean(priceTarget)}
        assetTicker={priceTarget?.ticker ?? ''}
        currentPriceCents={priceTarget?.currentPriceCents}
        isSubmitting={mutations.updatePrice.isPending}
        onClose={() => setPriceTarget(null)}
        onSubmit={handlePriceSubmit}
      />
    </PageWrapper>
  );
}
