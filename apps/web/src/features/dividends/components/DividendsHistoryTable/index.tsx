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

  strong {
    color: ${({ theme }) => theme.colors.textPrimary};
  }

  span {
    font-size: 0.75rem;
    color: ${({ theme }) => theme.colors.textSecondary};
  }
`;

const StatusBadge = styled.span<{ $status: DividendPaymentStatus }>`
  display: inline-flex;
  align-items: center;
  padding: 3px 9px;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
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

const AmountText = styled.span<{ $paid: boolean }>`
  font-weight: 700;
  color: ${({ theme, $paid }) => ($paid ? theme.colors.income : theme.colors.warning)};
`;

const FilterBar = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  flex-wrap: wrap;
`;

const SelectFilter = styled.select`
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  color: ${({ theme }) => theme.colors.textPrimary};
  padding: 6px 10px;
  font-size: 0.875rem;
`;

const Actions = styled.div`
  display: flex;
  align-items: center;
  gap: 6px;
`;

const IconAction = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background: transparent;
  color: ${({ theme }) => theme.colors.textSecondary};
  cursor: pointer;

  &:hover {
    color: ${({ theme }) => theme.colors.textPrimary};
    border-color: ${({ theme }) => theme.colors.textSecondary};
  }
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
      )}
    </Card>
  );
}
