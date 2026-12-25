import Decimal from 'decimal.js';
import { Pencil, Trash2 } from 'lucide-react';
import styled from 'styled-components';
import { EmptyState } from '../../../../components/common/EmptyState';
import { formatCentsToBRL } from '../../schemas/investment-form.schema';
import type { InvestmentTransactionWithAsset } from '../../types';
import { AssetBadge } from '../AssetBadge';

const DesktopWrapper = styled.div`
  overflow-x: auto;

  ${({ theme }) => theme.media.mobile} {
    display: none;
  }
`;

const Table = styled.table`
  width: 100%;
  min-width: 700px;
  border-collapse: collapse;
  font-size: 0.9rem;
`;

const Th = styled.th<{ $align?: 'left' | 'right' }>`
  text-align: ${({ $align }) => $align ?? 'left'};
  padding: 12px 10px;
  color: ${({ theme }) => theme.colors.textSecondary};
  font-weight: 600;
  font-size: 0.8125rem;
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  white-space: nowrap;
`;

const Tr = styled.tr`
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};

  &:hover {
    background-color: ${({ theme }) => theme.colors.surfaceElevated};
  }
`;

const Td = styled.td<{ $align?: 'left' | 'right' }>`
  text-align: ${({ $align }) => $align ?? 'left'};
  padding: 12px 10px;
  color: ${({ theme }) => theme.colors.textPrimary};
  vertical-align: middle;
  white-space: nowrap;
`;

const TypeBadge = styled.span<{ $type: 'buy' | 'sell' }>`
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  white-space: nowrap;
  flex-shrink: 0;
  background-color: ${({ theme, $type }) =>
    $type === 'buy' ? theme.colors.incomeSoft : theme.colors.expenseSoft};
  color: ${({ theme, $type }) => ($type === 'buy' ? theme.colors.income : theme.colors.expense)};
`;

const DeleteBtn = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: transparent;
  color: ${({ theme }) => theme.colors.textSecondary};
  cursor: pointer;

  ${({ theme }) => theme.media.mobile} {
    width: 44px;
    height: 44px;
  }

  &:hover:not(:disabled) {
    color: ${({ theme }) => theme.colors.expense};
    border-color: ${({ theme }) => theme.colors.expense};
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

const MobileList = styled.div`
  display: none;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.sm};

  ${({ theme }) => theme.media.mobile} {
    display: flex;
  }
`;

const MobileCard = styled.div`
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const MobileTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 8px;
`;

const MobileTitleGroup = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  min-width: 0;
`;

const MobileMeta = styled.div`
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 4px 10px;
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  font-variant-numeric: tabular-nums;
`;

function computeTotalCents(tx: InvestmentTransactionWithAsset): number {
  const gross = new Decimal(tx.quantity).times(tx.unit_price_cents);
  const total = tx.transaction_type === 'buy' ? gross.plus(tx.fees_cents) : gross.minus(tx.fees_cents);
  return total.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

export interface TransactionHistoryTableProps {
  transactions: InvestmentTransactionWithAsset[];
  isDeleting?: boolean;
  onEdit?: (tx: InvestmentTransactionWithAsset) => void;
  onDelete: (id: string) => void;
}

export function TransactionHistoryTable({
  transactions,
  isDeleting = false,
  onEdit,
  onDelete,
}: TransactionHistoryTableProps) {
  if (transactions.length === 0) {
    return (
      <EmptyState
        title="Nenhuma operação encontrada"
        description="Registre compras ou vendas de ativos para visualizar o histórico."
      />
    );
  }

  return (
    <>
      <DesktopWrapper>
        <Table>
          <thead>
            <tr>
              <Th>Data</Th>
              <Th>Ativo</Th>
              <Th>Operação</Th>
              <Th $align="right">Qtd</Th>
              <Th $align="right">Preço Unit.</Th>
              <Th $align="right">Taxas</Th>
              <Th $align="right">Total</Th>
              <Th $align="right">Ação</Th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((tx) => (
              <Tr key={tx.id}>
                <Td>{tx.transaction_date}</Td>
                <Td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong>{tx.ticker}</strong>
                    <AssetBadge type={tx.asset_type} />
                  </div>
                </Td>
                <Td>
                  <TypeBadge $type={tx.transaction_type}>
                    {tx.transaction_type === 'buy' ? 'Compra' : 'Venda'}
                  </TypeBadge>
                </Td>
                <Td $align="right">{tx.quantity.toLocaleString('pt-BR')}</Td>
                <Td $align="right">{formatCentsToBRL(tx.unit_price_cents)}</Td>
                <Td $align="right">{formatCentsToBRL(tx.fees_cents)}</Td>
                <Td $align="right">
                  <strong>{formatCentsToBRL(computeTotalCents(tx))}</strong>
                </Td>
                <Td $align="right">
                  <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    {onEdit && (
                      <DeleteBtn
                        type="button"
                        disabled={isDeleting}
                        title="Editar operação"
                        aria-label={`Editar operação ${tx.ticker} em ${tx.transaction_date}`}
                        onClick={() => onEdit(tx)}
                      >
                        <Pencil size={14} />
                      </DeleteBtn>
                    )}
                    <DeleteBtn
                      type="button"
                      disabled={isDeleting}
                      title="Excluir operação"
                      aria-label={`Excluir operação ${tx.ticker} em ${tx.transaction_date}`}
                      onClick={() => onDelete(tx.id)}
                    >
                      <Trash2 size={14} />
                    </DeleteBtn>
                  </div>
                </Td>
              </Tr>
            ))}
          </tbody>
        </Table>
      </DesktopWrapper>

      <MobileList>
        {transactions.map((tx) => (
          <MobileCard key={tx.id}>
            <MobileTop>
              <MobileTitleGroup>
                <strong>{tx.ticker}</strong>
                <AssetBadge type={tx.asset_type} />
                <TypeBadge $type={tx.transaction_type}>
                  {tx.transaction_type === 'buy' ? 'Compra' : 'Venda'}
                </TypeBadge>
              </MobileTitleGroup>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                {onEdit && (
                  <DeleteBtn
                    type="button"
                    disabled={isDeleting}
                    aria-label={`Editar operação ${tx.ticker}`}
                    onClick={() => onEdit(tx)}
                  >
                    <Pencil size={16} />
                  </DeleteBtn>
                )}
                <DeleteBtn
                  type="button"
                  disabled={isDeleting}
                  aria-label={`Excluir operação ${tx.ticker}`}
                  onClick={() => onDelete(tx.id)}
                >
                  <Trash2 size={16} />
                </DeleteBtn>
              </div>
            </MobileTop>
            <MobileMeta>
              <span>{tx.transaction_date.split('-').reverse().join('/')}</span>
              <span>
                {tx.quantity.toLocaleString('pt-BR')} × {formatCentsToBRL(tx.unit_price_cents)}
              </span>
            </MobileMeta>
            <MobileMeta>
              <span>Taxas: {formatCentsToBRL(tx.fees_cents)}</span>
              <strong style={{ color: 'inherit' }}>{formatCentsToBRL(computeTotalCents(tx))}</strong>
            </MobileMeta>
          </MobileCard>
        ))}
      </MobileList>
    </>
  );
}
