import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  DollarSign,
  Eye,
  Plus,
} from 'lucide-react';
import styled from 'styled-components';
import { Button } from '../../../../components/common/Button';
import { EmptyState } from '../../../../components/common/EmptyState';
import { formatCentsToBRL } from '../../schemas/investment-form.schema';
import type { PortfolioItem } from '../../types';
import { AssetBadge } from '../AssetBadge';

type SortKey =
  | 'ticker'
  | 'quantity'
  | 'average_price_cents'
  | 'current_price_cents'
  | 'market_value_cents'
  | 'unrealized_pnl_percent'
  | 'allocation_percent';

type SortDirection = 'asc' | 'desc';

const DesktopWrapper = styled.div`
  overflow-x: auto;

  ${({ theme }) => theme.media.mobile} {
    display: none;
  }
`;

const Table = styled.table`
  width: 100%;
  min-width: 740px;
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

const SortButton = styled.button`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  background: transparent;
  border: none;
  color: inherit;
  font: inherit;
  cursor: pointer;
  padding: 0;

  &:hover {
    color: ${({ theme }) => theme.colors.textPrimary};
  }
`;

const Tr = styled.tr`
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  transition: background-color 0.12s ease;

  &:hover {
    background-color: ${({ theme }) => theme.colors.surfaceElevated};
  }
`;

const Td = styled.td<{ $align?: 'left' | 'right'; $nowrap?: boolean }>`
  text-align: ${({ $align }) => $align ?? 'left'};
  padding: 12px 10px;
  color: ${({ theme }) => theme.colors.textPrimary};
  vertical-align: middle;
  white-space: ${({ $nowrap }) => ($nowrap ? 'nowrap' : 'normal')};
`;

const AssetCell = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1;
`;

const TickerRow = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
  font-weight: 700;
`;

const AssetName = styled.span`
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const PnlText = styled.div<{ $positive: boolean }>`
  color: ${({ theme, $positive }) => ($positive ? theme.colors.income : theme.colors.expense)};
  font-weight: 600;
  font-variant-numeric: tabular-nums;
`;

const PnlSub = styled.div`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const RowActions = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 6px;
`;

const IconAction = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  color: ${({ theme }) => theme.colors.textSecondary};
  cursor: pointer;

  &:hover {
    color: ${({ theme }) => theme.colors.textPrimary};
    border-color: ${({ theme }) => theme.colors.primary};
  }
`;

// Mobile expandable cards
const MobileList = styled.div`
  display: none;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.sm};

  ${({ theme }) => theme.media.mobile} {
    display: flex;
  }
`;

const MobileSortBar = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 4px;
`;

const MobileSortSelect = styled.select`
  flex: 1;
  min-width: 0;
  min-height: 44px;
  padding: 8px 12px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: 1rem;
  font-weight: 500;
`;

const MobileSortDirBtn = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  color: ${({ theme }) => theme.colors.textPrimary};
  cursor: pointer;
  flex-shrink: 0;
`;

const MobileCard = styled.div`
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: 12px 14px;
`;

const MobileCardHeader = styled.button`
  width: 100%;
  min-height: 44px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  background: transparent;
  border: none;
  color: inherit;
  cursor: pointer;
  text-align: left;
  padding: 0;
`;

const MobileCardRight = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  text-align: right;
  flex-shrink: 0;
  font-variant-numeric: tabular-nums;

  svg {
    flex-shrink: 0;
  }
`;

const MobileDetails = styled.div`
  margin-top: 12px;
  padding-top: 12px;
  border-top: 1px solid ${({ theme }) => theme.colors.border};
  display: flex;
  flex-direction: column;
  gap: 8px;
  font-size: 0.875rem;
`;

const MobileDetailRow = styled.div`
  display: flex;
  justify-content: space-between;
  gap: 10px;
  color: ${({ theme }) => theme.colors.textSecondary};

  strong {
    color: ${({ theme }) => theme.colors.textPrimary};
    text-align: right;
  }
`;

const MobileActions = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin-top: 6px;

  & > button {
    width: 100%;
    padding-left: 8px;
    padding-right: 8px;
    font-size: 0.8125rem;
  }
`;

export interface PortfolioTableProps {
  positions: PortfolioItem[];
  onSelectAsset: (assetId: string) => void;
  onUpdatePrice: (item: PortfolioItem) => void;
  onNewTransaction: (assetId: string) => void;
}

export function PortfolioTable({
  positions,
  onSelectAsset,
  onUpdatePrice,
  onNewTransaction,
}: PortfolioTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>('market_value_cents');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'ticker' ? 'asc' : 'desc');
    }
  };

  const sorted = useMemo(() => {
    return [...positions].sort((a, b) => {
      let cmp = 0;
      if (sortKey === 'ticker') {
        cmp = a.asset.ticker.localeCompare(b.asset.ticker);
      } else {
        const aVal = a[sortKey] ?? a.average_price_cents;
        const bVal = b[sortKey] ?? b.average_price_cents;
        cmp = aVal - bVal;
      }
      return sortDir === 'asc' ? cmp : -cmp;
    });
  }, [positions, sortKey, sortDir]);

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) return <ArrowUpDown size={13} />;
    return sortDir === 'asc' ? <ArrowUp size={13} /> : <ArrowDown size={13} />;
  };

  if (positions.length === 0) {
    return (
      <EmptyState
        title="Nenhum ativo em custódia"
        description="Cadastre um ativo e registre sua primeira operação de compra para acompanhar sua carteira."
      />
    );
  }

  return (
    <>
      <DesktopWrapper>
        <Table>
          <thead>
            <tr>
              <Th>
                <SortButton onClick={() => handleSort('ticker')}>
                  Ativo {renderSortIcon('ticker')}
                </SortButton>
              </Th>
              <Th $align="right">
                <SortButton onClick={() => handleSort('quantity')}>
                  Qtd {renderSortIcon('quantity')}
                </SortButton>
              </Th>
              <Th $align="right">
                <SortButton onClick={() => handleSort('average_price_cents')}>
                  Preço Médio {renderSortIcon('average_price_cents')}
                </SortButton>
              </Th>
              <Th $align="right">
                <SortButton onClick={() => handleSort('current_price_cents')}>
                  Cotação {renderSortIcon('current_price_cents')}
                </SortButton>
              </Th>
              <Th $align="right">
                <SortButton onClick={() => handleSort('market_value_cents')}>
                  Valor Atual {renderSortIcon('market_value_cents')}
                </SortButton>
              </Th>
              <Th $align="right">
                <SortButton onClick={() => handleSort('unrealized_pnl_percent')}>
                  Rentabilidade {renderSortIcon('unrealized_pnl_percent')}
                </SortButton>
              </Th>
              <Th $align="right">
                <SortButton onClick={() => handleSort('allocation_percent')}>
                  Alocação {renderSortIcon('allocation_percent')}
                </SortButton>
              </Th>
              <Th $align="right">Ações</Th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((item) => {
              const pnlPositive = item.unrealized_pnl_cents >= 0;
              return (
                <Tr key={item.asset.id}>
                  <Td>
                    <AssetCell>
                      <TickerRow>
                        <span>{item.asset.ticker}</span>
                        <AssetBadge type={item.asset.asset_type} />
                      </TickerRow>
                      <AssetName>{item.asset.name}</AssetName>
                    </AssetCell>
                  </Td>
                  <Td $align="right" $nowrap>{item.quantity.toLocaleString('pt-BR')}</Td>
                  <Td $align="right" $nowrap>{formatCentsToBRL(item.average_price_cents)}</Td>
                  <Td $align="right" $nowrap>
                    {item.current_price_cents !== null ? (
                      <div>
                        <div>{formatCentsToBRL(item.current_price_cents)}</div>
                        <PnlSub>{item.price_reference_date}</PnlSub>
                      </div>
                    ) : (
                      <PnlSub>Sem cotação</PnlSub>
                    )}
                  </Td>
                  <Td $align="right" $nowrap>{formatCentsToBRL(item.market_value_cents)}</Td>
                  <Td $align="right" $nowrap>
                    <PnlText $positive={pnlPositive}>
                      {pnlPositive ? '+' : ''}
                      {item.unrealized_pnl_percent.toFixed(2)}%
                    </PnlText>
                    <PnlSub>{formatCentsToBRL(item.unrealized_pnl_cents)}</PnlSub>
                  </Td>
                  <Td $align="right" $nowrap>{item.allocation_percent.toFixed(2)}%</Td>
                  <Td $align="right">
                    <RowActions>
                      <IconAction
                        title="Atualizar cotação"
                        aria-label={`Atualizar cotação de ${item.asset.ticker}`}
                        onClick={() => onUpdatePrice(item)}
                      >
                        <DollarSign size={14} />
                      </IconAction>
                      <IconAction
                        title="Nova operação"
                        aria-label={`Nova operação em ${item.asset.ticker}`}
                        onClick={() => onNewTransaction(item.asset.id)}
                      >
                        <Plus size={14} />
                      </IconAction>
                      <IconAction
                        title="Ver detalhes"
                        aria-label={`Detalhes de ${item.asset.ticker}`}
                        onClick={() => onSelectAsset(item.asset.id)}
                      >
                        <Eye size={14} />
                      </IconAction>
                    </RowActions>
                  </Td>
                </Tr>
              );
            })}
          </tbody>
        </Table>
      </DesktopWrapper>

      <MobileList>
        <MobileSortBar>
          <MobileSortSelect
            aria-label="Ordenar ativos por"
            value={sortKey}
            onChange={(e) => {
              const nextKey = e.target.value as SortKey;
              setSortKey(nextKey);
              setSortDir(nextKey === 'ticker' ? 'asc' : 'desc');
            }}
          >
            <option value="market_value_cents">Ordenar: Valor Atual</option>
            <option value="unrealized_pnl_percent">Ordenar: Rentabilidade</option>
            <option value="allocation_percent">Ordenar: Alocação</option>
            <option value="ticker">Ordenar: Ticker (A-Z)</option>
            <option value="quantity">Ordenar: Quantidade</option>
          </MobileSortSelect>
          <MobileSortDirBtn
            type="button"
            aria-label={sortDir === 'asc' ? 'Ordem crescente' : 'Ordem decrescente'}
            onClick={() => setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
          >
            {sortDir === 'asc' ? <ArrowUp size={16} /> : <ArrowDown size={16} />}
          </MobileSortDirBtn>
        </MobileSortBar>

        {sorted.map((item) => {
          const isOpen = expandedId === item.asset.id;
          const pnlPositive = item.unrealized_pnl_cents >= 0;
          return (
            <MobileCard key={item.asset.id}>
              <MobileCardHeader
                type="button"
                onClick={() => setExpandedId(isOpen ? null : item.asset.id)}
              >
                <AssetCell>
                  <TickerRow>
                    <span>{item.asset.ticker}</span>
                    <AssetBadge type={item.asset.asset_type} />
                  </TickerRow>
                  <AssetName>{item.asset.name}</AssetName>
                </AssetCell>
                <MobileCardRight>
                  <div>
                    <div>
                      <strong>{formatCentsToBRL(item.market_value_cents)}</strong>
                    </div>
                    <PnlText $positive={pnlPositive}>
                      {pnlPositive ? '+' : ''}
                      {item.unrealized_pnl_percent.toFixed(2)}%
                    </PnlText>
                  </div>
                  {isOpen ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
                </MobileCardRight>
              </MobileCardHeader>

              {isOpen && (
                <MobileDetails>
                  <MobileDetailRow>
                    <span>Quantidade</span>
                    <strong>{item.quantity.toLocaleString('pt-BR')}</strong>
                  </MobileDetailRow>
                  <MobileDetailRow>
                    <span>Preço Médio</span>
                    <strong>{formatCentsToBRL(item.average_price_cents)}</strong>
                  </MobileDetailRow>
                  <MobileDetailRow>
                    <span>Cotação Atual</span>
                    <strong>
                      {item.current_price_cents !== null
                        ? formatCentsToBRL(item.current_price_cents)
                        : 'Sem cotação'}
                    </strong>
                  </MobileDetailRow>
                  <MobileDetailRow>
                    <span>Lucro Não Realizado</span>
                    <strong>{formatCentsToBRL(item.unrealized_pnl_cents)}</strong>
                  </MobileDetailRow>
                  <MobileDetailRow>
                    <span>Alocação</span>
                    <strong>{item.allocation_percent.toFixed(2)}%</strong>
                  </MobileDetailRow>
                  <MobileActions>
                    <Button size="sm" variant="secondary" onClick={() => onUpdatePrice(item)}>
                      Cotação
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => onNewTransaction(item.asset.id)}
                    >
                      Operação
                    </Button>
                    <Button size="sm" onClick={() => onSelectAsset(item.asset.id)}>
                      Detalhes
                    </Button>
                  </MobileActions>
                </MobileDetails>
              )}
            </MobileCard>
          );
        })}
      </MobileList>
    </>
  );
}
