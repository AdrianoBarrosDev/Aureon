import Decimal from 'decimal.js';
import { Pencil, Repeat, Trash2 } from 'lucide-react';
import styled from 'styled-components';
import { formatCurrency } from '@aureon/shared';
import type { FinancialCategory, UnifiedTransactionItem } from '../../types';

export interface TransactionItemProps {
  item: UnifiedTransactionItem;
  category?: FinancialCategory;
  onEdit: (item: UnifiedTransactionItem) => void;
  onDelete: (item: UnifiedTransactionItem) => void;
}

const Row = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};
  padding: 12px 14px;
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};

  ${({ theme }) => theme.media.mobile} {
    flex-direction: column;
    align-items: flex-start;
  }
`;

const Left = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
`;

const TitleLine = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
`;

const Description = styled.span`
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const Badge = styled.span<{ $bg: string; $color: string }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 500;
  background-color: ${({ $bg }) => $bg};
  color: ${({ $color }) => $color};
`;

const MetaLine = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const Right = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  flex-shrink: 0;

  ${({ theme }) => theme.media.mobile} {
    width: 100%;
    justify-content: space-between;
  }
`;

const Amount = styled.span<{ $kind: 'income' | 'expense' }>`
  font-size: 1rem;
  font-weight: 700;
  color: ${({ theme, $kind }) =>
    $kind === 'income' ? theme.colors.income : theme.colors.expense};
`;

const Actions = styled.div`
  display: flex;
  align-items: center;
  gap: 4px;
`;

const ActionBtn = styled.button<{ $danger?: boolean }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 6px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: none;
  background: transparent;
  color: ${({ theme }) => theme.colors.textSecondary};
  cursor: pointer;
  transition: all 0.15s ease;

  ${({ theme }) => theme.media.mobile} {
    min-width: 44px;
    min-height: 44px;
  }

  &:hover {
    background-color: ${({ theme }) => theme.colors.surface};
    color: ${({ theme, $danger }) =>
      $danger ? theme.colors.expense : theme.colors.textPrimary};
  }
`;

const RECURRENCE_LABEL = {
  none: null,
  monthly: 'Mensal',
  yearly: 'Anual',
} as const;

export function TransactionItem({ item, category, onEdit, onDelete }: TransactionItemProps) {
  const formattedAmount = formatCurrency(new Decimal(item.amount_cents).div(100).toNumber());
  const recurrenceLabel = RECURRENCE_LABEL[item.recurrence];

  return (
    <Row>
      <Left>
        <TitleLine>
          <Description>{item.description}</Description>
          {category && (
            <Badge
              $bg={category.color ? `${category.color}22` : 'rgba(148, 163, 184, 0.16)'}
              $color={category.color ?? '#94A3B8'}
            >
              {category.name}
            </Badge>
          )}
          {item.kind === 'expense' && item.payment_status === 'pending' && (
            <Badge $bg="rgba(245, 158, 11, 0.16)" $color="#F59E0B">
              Pendente
            </Badge>
          )}
          {recurrenceLabel && (
            <Badge $bg="rgba(59, 130, 246, 0.14)" $color="#3B82F6">
              <Repeat size={11} />
              {recurrenceLabel}
            </Badge>
          )}
        </TitleLine>

        {(item.notes || item.due_date) && (
          <MetaLine>
            {item.due_date && <span>Vencimento: {item.due_date.split('-').reverse().join('/')}</span>}
            {item.notes && <span>{item.notes}</span>}
          </MetaLine>
        )}
      </Left>

      <Right>
        <Amount $kind={item.kind}>
          {item.kind === 'income' ? '+' : '-'} {formattedAmount}
        </Amount>

        <Actions>
          <ActionBtn aria-label={`Editar ${item.description}`} onClick={() => onEdit(item)}>
            <Pencil size={16} />
          </ActionBtn>
          <ActionBtn
            $danger
            aria-label={`Excluir ${item.description}`}
            onClick={() => onDelete(item)}
          >
            <Trash2 size={16} />
          </ActionBtn>
        </Actions>
      </Right>
    </Row>
  );
}
