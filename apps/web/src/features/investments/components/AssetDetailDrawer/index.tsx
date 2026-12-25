import { useEffect, useState } from 'react';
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
  z-index: ${({ theme }) => theme.zIndex.drawer};
  background-color: rgba(17, 42, 34, 0.56);
  backdrop-filter: blur(2px);
  display: flex;
  justify-content: flex-end;
`;

const Drawer = styled.aside`
  width: 100%;
  max-width: 820px;
  height: 100%;
  height: 100dvh;
  background-color: ${({ theme }) => theme.colors.surface};
  border-left: 1px solid ${({ theme }) => theme.colors.border};
  padding: ${({ theme }) => theme.spacing.lg};
  overflow-y: auto;
  overscroll-behavior: contain;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};

  ${({ theme }) => theme.media.mobile} {
    border-left: none;
    padding: calc(16px + env(safe-area-inset-top)) 16px calc(24px + env(safe-area-inset-bottom));
    gap: ${({ theme }) => theme.spacing.md};
  }
`;

const DrawerHeader = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const DrawerHeaderText = styled.div`
  min-width: 0;
  flex: 1;
`;

const TitleRow = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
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
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: none;
  border-radius: ${({ theme }) => theme.radii.pill};
  color: ${({ theme }) => theme.colors.textSecondary};
  cursor: pointer;
  padding: 6px;
  flex-shrink: 0;

  ${({ theme }) => theme.media.tabletDown} {
    min-width: 44px;
    min-height: 44px;
    margin: -8px -8px -8px 0;
  }

  &:hover {
    color: ${({ theme }) => theme.colors.textPrimary};
    background-color: ${({ theme }) => theme.colors.surfaceElevated};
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
  min-width: 0;
`;

const MetricLabel = styled.div`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const MetricValue = styled.div`
  font-size: clamp(0.9375rem, 3.6vw, 1rem);
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
  margin-top: 2px;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
`;

const ActionsRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm};

  ${({ theme }) => theme.media.mobile} {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));

    & > button {
      width: 100%;
    }
  }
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

  useEffect(() => {
    if (!assetId) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [assetId, onClose]);

  if (!assetId) return null;

  const detail = detailQuery.data;
  const prices = priceHistoryQuery.data ?? [];
  const transactions = txQuery.data ?? [];

  return (
    <Backdrop onClick={onClose}>
      <Drawer onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Detalhes do ativo">
        <DrawerHeader>
          <DrawerHeaderText>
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
          </DrawerHeaderText>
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
