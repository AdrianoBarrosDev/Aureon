import { useState } from 'react';
import { DollarSign, Edit3, Plus, Trash2, X } from 'lucide-react';
import styled from 'styled-components';
import { Button } from '../../../../components/common/Button';
import { LoadingState } from '../../../../components/common/LoadingState';
import { useAssetDetail, useInvestmentTransactions, usePriceHistory } from '../../hooks/usePortfolio';
import { formatCentsToBRL } from '../../schemas/investment-form.schema';
import type { Asset } from '../../types';
import { AssetBadge } from '../AssetBadge';
import { PriceHistoryChart } from '../PriceHistoryChart';
import { TransactionHistoryTable } from '../TransactionHistoryTable';

const Backdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: 50;
  background-color: rgba(2, 6, 23, 0.72);
  display: flex;
  justify-content: flex-end;
`;

const Drawer = styled.aside`
  width: 100%;
  max-width: 620px;
  height: 100%;
  background-color: ${({ theme }) => theme.colors.surface};
  border-left: 1px solid ${({ theme }) => theme.colors.border};
  padding: ${({ theme }) => theme.spacing.lg};
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};
`;

const DrawerHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};
`;

const TitleRow = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
`;

const Title = styled.h2`
  font-size: 1.25rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const Subtitle = styled.p`
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  margin-top: 2px;
`;

const CloseBtn = styled.button`
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textSecondary};
  cursor: pointer;
  padding: 4px;

  &:hover {
    color: ${({ theme }) => theme.colors.textPrimary};
  }
`;

const MetricsGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.sm};
`;

const MetricBox = styled.div`
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  padding: 10px 12px;
`;

const MetricLabel = styled.div`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const MetricValue = styled.div`
  font-size: 1rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
  margin-top: 2px;
`;

const ActionsRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const SectionTitle = styled.h3`
  font-size: 0.9375rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textPrimary};
  margin-bottom: ${({ theme }) => theme.spacing.sm};
`;

export interface AssetDetailDrawerProps {
  assetId: string | null;
  isDeletingTx?: boolean;
  onClose: () => void;
  onEditAsset: (asset: Asset) => void;
  onDeleteAsset?: (assetId: string) => Promise<void>;
  onUpdatePrice: (assetId: string, ticker: string, currentPriceCents: number | null) => void;
  onNewTransaction: (assetId: string) => void;
  onDeleteTransaction: (txId: string) => void;
}

export function AssetDetailDrawer({
  assetId,
  isDeletingTx = false,
  onClose,
  onEditAsset,
  onDeleteAsset,
  onUpdatePrice,
  onNewTransaction,
  onDeleteTransaction,
}: AssetDetailDrawerProps) {
  const [deleteAssetError, setDeleteAssetError] = useState<string | null>(null);
  const detailQuery = useAssetDetail(assetId);
  const priceHistoryQuery = usePriceHistory(assetId);
  const txQuery = useInvestmentTransactions(assetId ? { assetId } : {});

  if (!assetId) return null;

  const detail = detailQuery.data;
  const prices = priceHistoryQuery.data ?? [];
  const transactions = txQuery.data ?? [];

  return (
    <Backdrop onClick={onClose}>
      <Drawer onClick={(e) => e.stopPropagation()}>
        <DrawerHeader>
          <div>
            {detail ? (
              <>
                <TitleRow>
                  <Title>{detail.asset.ticker}</Title>
                  <AssetBadge type={detail.asset.asset_type} />
                </TitleRow>
                <Subtitle>{detail.asset.name}</Subtitle>
              </>
            ) : (
              <Title>Detalhes do Ativo</Title>
            )}
          </div>
          <CloseBtn type="button" onClick={onClose} aria-label="Fechar detalhes">
            <X size={20} />
          </CloseBtn>
        </DrawerHeader>

        {detailQuery.isLoading || !detail ? (
          <LoadingState message="Carregando detalhes do ativo..." />
        ) : (
          <>
            <ActionsRow>
              <Button
                size="sm"
                onClick={() => onNewTransaction(detail.asset.id)}
              >
                <Plus size={14} /> Nova Operação
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  onUpdatePrice(detail.asset.id, detail.asset.ticker, detail.latest_price_cents)
                }
              >
                <DollarSign size={14} /> Atualizar Cotação
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onEditAsset(detail.asset)}
              >
                <Edit3 size={14} /> Editar Ativo
              </Button>
              {onDeleteAsset && (
                <Button
                  size="sm"
                  variant="danger"
                  onClick={async () => {
                    setDeleteAssetError(null);
                    if (!window.confirm(`Deseja realmente excluir o ativo ${detail.asset.ticker}?`)) {
                      return;
                    }
                    try {
                      await onDeleteAsset(detail.asset.id);
                      onClose();
                    } catch (err) {
                      setDeleteAssetError(
                        err instanceof Error ? err.message : 'Não foi possível excluir o ativo.',
                      );
                    }
                  }}
                >
                  <Trash2 size={14} /> Excluir Ativo
                </Button>
              )}
            </ActionsRow>
            {deleteAssetError && (
              <div style={{ color: '#EF4444', fontSize: '0.875rem', fontWeight: 500 }}>
                {deleteAssetError}
              </div>
            )}

            <MetricsGrid>
              <MetricBox>
                <MetricLabel>Quantidade em Custódia</MetricLabel>
                <MetricValue>
                  {(detail.position?.quantity ?? 0).toLocaleString('pt-BR')}
                </MetricValue>
              </MetricBox>
              <MetricBox>
                <MetricLabel>Preço Médio</MetricLabel>
                <MetricValue>
                  {formatCentsToBRL(detail.position?.average_price_cents ?? 0)}
                </MetricValue>
              </MetricBox>
              <MetricBox>
                <MetricLabel>Última Cotação</MetricLabel>
                <MetricValue>
                  {detail.latest_price_cents !== null
                    ? formatCentsToBRL(detail.latest_price_cents)
                    : 'Sem cotação'}
                </MetricValue>
              </MetricBox>
              <MetricBox>
                <MetricLabel>Lucro Realizado</MetricLabel>
                <MetricValue>
                  {formatCentsToBRL(detail.position?.realized_pnl_cents ?? 0)}
                </MetricValue>
              </MetricBox>
            </MetricsGrid>

            <div>
              <SectionTitle>Histórico de Cotações</SectionTitle>
              <PriceHistoryChart prices={prices} />
            </div>

            <div>
              <SectionTitle>Operações do Ativo</SectionTitle>
              <TransactionHistoryTable
                transactions={transactions}
                isDeleting={isDeletingTx}
                onDelete={onDeleteTransaction}
              />
            </div>
          </>
        )}
      </Drawer>
    </Backdrop>
  );
}
