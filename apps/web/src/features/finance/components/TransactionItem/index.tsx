import Decimal from 'decimal.js';
import { CreditCard, Pencil, Repeat, Trash2 } from 'lucide-react';
import styled from 'styled-components';
import { formatCurrency } from '@aureon/shared';
import { useCreditCards } from '../../../credit-cards/hooks/useCreditCards';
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
    gap: 10px;
    padding: 12px;
  }
`;

const Left = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;

  ${({ theme }) => theme.media.mobile} {
    width: 100%;
  }
`;

const TitleLine = styled.div`
  display: flex;
  align-items: center;
  gap: 6px 8px;
  flex-wrap: wrap;
`;

const Description = styled.span`
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textPrimary};
  overflow-wrap: anywhere;
`;

const Badge = styled.span<{ $bg: string; $color: string }>`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 500;
  max-width: 100%;
  background-color: ${({ $bg }) => $bg};
  color: ${({ $color }) => $color};
`;

const MetaLine = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 10px;
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  overflow-wrap: anywhere;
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

  ${({ theme }) => theme.media.tabletDown} {
    min-width: 44px;
    min-height: 44px;
  }

  &:hover,
  &:active {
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

function formatInvoiceShort(ym: string | null | undefined): string {
  if (!ym) return '';
  const [y, m] = ym.split('-');
  return `${m}/${(y ?? '').slice(-2)}`;
}

export function TransactionItem({ item, category, onEdit, onDelete }: TransactionItemProps) {
  const formattedAmount = formatCurrency(new Decimal(item.amount_cents).div(100).toNumber());
  const recurrenceLabel = RECURRENCE_LABEL[item.recurrence];
  const cardsQuery = useCreditCards();
  const rawExp = item.rawExpense;
  const card = rawExp?.credit_card_id
    ? cardsQuery.data?.cards.find((c) => c.id === rawExp.credit_card_id)
    : undefined;

  return (
    <Row>
      <Left>
        <TitleLine>
          <Description>
            {item.description}
            {rawExp?.installment_number && rawExp?.installment_total
              ? ` (${rawExp.installment_number}/${rawExp.installment_total})`
              : ''}
          </Description>
          {category && (
            <Badge
              $bg={category.color ? `${category.color}22` : 'rgba(90, 110, 101, 0.14)'}
              $color={category.color ?? '#5A6E65'}
            >
              {category.name}
            </Badge>
          )}
          {item.kind === 'expense' && rawExp?.credit_card_id ? (
            item.payment_status === 'paid' ? (
              <Badge $bg="rgba(22, 163, 74, 0.12)" $color="#16A34A">
                <CreditCard size={11} />
                {card ? card.name : 'Cartão'} • Fatura Paga ✓
              </Badge>
            ) : (
              <Badge $bg="rgba(19, 60, 46, 0.10)" $color="#133C2E">
                <CreditCard size={11} />
                {card ? card.name : 'Cartão'} • Fatura {formatInvoiceShort(rawExp.invoice_month)}
              </Badge>
            )
          ) : item.kind === 'expense' && item.payment_status === 'paid' ? (
            <Badge $bg="rgba(22, 163, 74, 0.12)" $color="#16A34A">
              Pago • Conta
            </Badge>
          ) : item.kind === 'expense' && item.payment_status === 'pending' ? (
            <Badge $bg="rgba(217, 119, 6, 0.14)" $color="#D97706">
              Pendente
            </Badge>
          ) : null}
          {recurrenceLabel && (
            <Badge $bg="rgba(19, 60, 46, 0.10)" $color="#133C2E">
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
