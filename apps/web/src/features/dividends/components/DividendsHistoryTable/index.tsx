import { Pencil, Trash2 } from 'lucide-react';
import styled from 'styled-components';
import { Card } from '../../../../components/common/Card';
import { EmptyState } from '../../../../components/common/EmptyState';
import { EVENT_TYPE_LABELS, PAYMENT_STATUS_LABELS } from '../../constants/labels';
import { formatCentsToBRL, formatDateBR } from '../../schemas/dividend-form.schema';
import type { DividendPaymentStatus, DividendWithAsset } from '../../types';

const TableWrap = styled.div`
  width: 100%;
  overflow-x: auto;

  ${({ theme }) => theme.media.mobile} {
    display: none;
  }
`;

const Table = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: 0.875rem;
`;

const Th = styled.th`
  text-align: left;
  padding: 10px 12px;
  color: ${({ theme }) => theme.colors.textSecondary};
  font-weight: 600;
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  white-space: nowrap;
`;

const Td = styled.td`
  padding: 12px;
  color: ${({ theme }) => theme.colors.textPrimary};
  border-bottom: 1px solid ${({ theme }) => theme.colors.border};
  white-space: nowrap;
`;

const TickerCell = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;

  strong {
    color: ${({ theme }) => theme.colors.textPrimary};
  }

  span {
    font-size: 0.75rem;
    color: ${({ theme }) => theme.colors.textSecondary};
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

const StatusBadge = styled.span<{ $status: DividendPaymentStatus }>`
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  white-space: nowrap;
  background-color: ${({ theme, $status }) => {
    if ($status === 'paid') return theme.colors.incomeSoft;
    if ($status === 'cancelled') return theme.colors.expenseSoft;
    if ($status === 'pending') return theme.colors.warningSoft;
    return 'rgba(6, 182, 212, 0.16)';
  }};
  color: ${({ theme, $status }) => {
    if ($status === 'paid') return theme.colors.income;
    if ($status === 'cancelled') return theme.colors.expense;
    if ($status === 'pending') return theme.colors.warning;
    return theme.colors.info;
  }};
`;

const TypeChip = styled.span`
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  color: ${({ theme }) => theme.colors.textSecondary};
  white-space: nowrap;
`;

const AmountText = styled.span<{ $paid: boolean }>`
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: ${({ theme, $paid }) => ($paid ? theme.colors.income : theme.colors.warning)};
`;

const FilterBar = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  flex-wrap: wrap;

  ${({ theme }) => theme.media.mobile} {
    width: 100%;
  }
`;

const SelectFilter = styled.select`
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  color: ${({ theme }) => theme.colors.textPrimary};
  padding: 6px 10px;
  font-size: 0.875rem;

  ${({ theme }) => theme.media.tabletDown} {
    min-height: 44px;
    font-size: 1rem;
  }

  ${({ theme }) => theme.media.mobile} {
    width: 100%;
  }
`;

const Actions = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
`;

const IconAction = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background: transparent;
  color: ${({ theme }) => theme.colors.textSecondary};
  cursor: pointer;

  ${({ theme }) => theme.media.mobile} {
    width: 44px;
    height: 44px;
  }

  &:hover {
    color: ${({ theme }) => theme.colors.textPrimary};
    border-color: ${({ theme }) => theme.colors.textSecondary};
  }
`;

const MobileList = styled.div`
  display: none;
  flex-direction: column;
  gap: 10px;

  ${({ theme }) => theme.media.mobile} {
    display: flex;
  }
`;

const MobileCard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const MobileTop = styled.div`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
`;

const MobileBadges = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 4px;
`;

const MobileMetaGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid ${({ theme }) => theme.colors.border};
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};

  strong {
    display: block;
    font-size: 0.8125rem;
    color: ${({ theme }) => theme.colors.textPrimary};
    margin-top: 2px;
  }
`;

const MobileBottom = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid ${({ theme }) => theme.colors.border};
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

export interface DividendsHistoryTableProps {
  dividends: DividendWithAsset[];
  statusFilter: DividendPaymentStatus | 'all';
  onStatusFilterChange: (status: DividendPaymentStatus | 'all') => void;
  onEdit: (dividend: DividendWithAsset) => void;
  onDelete: (dividend: DividendWithAsset) => void;
}

export function DividendsHistoryTable({
  dividends,
  statusFilter,
  onStatusFilterChange,
  onEdit,
  onDelete,
}: DividendsHistoryTableProps) {
  return (
    <Card
      title="Histórico e Lançamentos de Proventos"
      subtitle="Distinção entre proventos efetivamente pagos (em caixa) e previstos"
      actions={
        <FilterBar>
          <SelectFilter
            aria-label="Filtrar por status"
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value as DividendPaymentStatus | 'all')}
          >
            <option value="all">Todos os status</option>
            <option value="paid">Pagos (Recebidos)</option>
            <option value="announced">Anunciados (Previstos)</option>
            <option value="pending">Pendentes (Previstos)</option>
            <option value="cancelled">Cancelados</option>
          </SelectFilter>
        </FilterBar>
      }
    >
      {dividends.length === 0 ? (
        <EmptyState
          title="Nenhum provento encontrado"
          description="Ajuste os filtros ou registre um novo provento para visualizar o histórico."
        />
      ) : (
        <>
          <TableWrap>
            <Table>
              <thead>
                <tr>
                  <Th>Ativo</Th>
                  <Th>Tipo</Th>
                  <Th>Data-Com</Th>
                  <Th>Pagamento</Th>
                  <Th>Qtd.</Th>
                  <Th>Valor / Cota</Th>
                  <Th>Total</Th>
                  <Th>Status</Th>
                  <Th>Ações</Th>
                </tr>
              </thead>
              <tbody>
                {dividends.map((item) => {
                  const isPaid = item.payment_status === 'paid';
                  return (
                    <tr key={item.id}>
                      <Td>
                        <TickerCell>
                          <strong>{item.ticker}</strong>
                          <span>{item.asset_name}</span>
                        </TickerCell>
                      </Td>
                      <Td>{EVENT_TYPE_LABELS[item.event_type]}</Td>
                      <Td>{formatDateBR(item.com_date)}</Td>
                      <Td>{formatDateBR(item.payment_date)}</Td>
                      <Td>{item.quantity_reference}</Td>
                      <Td>{formatCentsToBRL(item.amount_per_unit_cents)}</Td>
                      <Td>
                        <AmountText $paid={isPaid}>
                          {formatCentsToBRL(item.total_amount_cents)}
                        </AmountText>
                      </Td>
                      <Td>
                        <StatusBadge $status={item.payment_status}>
                          {PAYMENT_STATUS_LABELS[item.payment_status]}
                        </StatusBadge>
                      </Td>
                      <Td>
                        <Actions>
                          <IconAction
                            type="button"
                            aria-label={`Editar provento de ${item.ticker}`}
                            onClick={() => onEdit(item)}
                          >
                            <Pencil size={14} />
                          </IconAction>
                          <IconAction
                            type="button"
                            aria-label={`Excluir provento de ${item.ticker}`}
                            onClick={() => onDelete(item)}
                          >
                            <Trash2 size={14} />
                          </IconAction>
                        </Actions>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          </TableWrap>

          <MobileList>
            {dividends.map((item) => {
              const isPaid = item.payment_status === 'paid';
              return (
                <MobileCard key={item.id}>
                  <MobileTop>
                    <TickerCell>
                      <strong>{item.ticker}</strong>
                      <span>{item.asset_name}</span>
                      <MobileBadges>
                        <TypeChip>{EVENT_TYPE_LABELS[item.event_type]}</TypeChip>
                        <StatusBadge $status={item.payment_status}>
                          {PAYMENT_STATUS_LABELS[item.payment_status]}
                        </StatusBadge>
                      </MobileBadges>
                    </TickerCell>
                    <AmountText $paid={isPaid} style={{ fontSize: '1rem', flexShrink: 0 }}>
                      {formatCentsToBRL(item.total_amount_cents)}
                    </AmountText>
                  </MobileTop>

                  <MobileMetaGrid>
                    <div>
                      Data-Com
                      <strong>{formatDateBR(item.com_date)}</strong>
                    </div>
                    <div>
                      Pagamento
                      <strong>{formatDateBR(item.payment_date)}</strong>
                    </div>
                  </MobileMetaGrid>

                  <MobileBottom>
                    <span>
                      {item.quantity_reference} × {formatCentsToBRL(item.amount_per_unit_cents)}
                    </span>
                    <Actions>
                      <IconAction
                        type="button"
                        aria-label={`Editar provento de ${item.ticker}`}
                        onClick={() => onEdit(item)}
                      >
                        <Pencil size={16} />
                      </IconAction>
                      <IconAction
                        type="button"
                        aria-label={`Excluir provento de ${item.ticker}`}
                        onClick={() => onDelete(item)}
                      >
                        <Trash2 size={16} />
                      </IconAction>
                    </Actions>
                  </MobileBottom>
                </MobileCard>
              );
            })}
          </MobileList>
        </>
      )}
    </Card>
  );
}
