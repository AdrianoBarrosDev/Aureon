import { useMemo } from 'react';
import styled from 'styled-components';
import { EmptyState } from '../../../../components/common/EmptyState';
import { LoadingState } from '../../../../components/common/LoadingState';
import type { FinancialCategory, UnifiedTransactionItem } from '../../types';
import { TransactionItem } from '../TransactionItem';

export interface TransactionListProps {
  items: UnifiedTransactionItem[];
  categories: FinancialCategory[];
  isLoading: boolean;
  onEdit: (item: UnifiedTransactionItem) => void;
  onDelete: (item: UnifiedTransactionItem) => void;
}

const GroupsContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};

  ${({ theme }) => theme.media.mobile} {
    gap: ${({ theme }) => theme.spacing.md};
  }
`;

const DateGroup = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.sm};
`;

const DateHeader = styled.h3`
  font-size: 0.8125rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.04em;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const ItemsList = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.xs};

  ${({ theme }) => theme.media.mobile} {
    gap: ${({ theme }) => theme.spacing.sm};
  }
`;

function formatIsoDateBr(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}

export function TransactionList({
  items,
  categories,
  isLoading,
  onEdit,
  onDelete,
}: TransactionListProps) {
  const categoryMap = useMemo(() => {
    return new Map(categories.map((cat) => [cat.id, cat]));
  }, [categories]);

  const grouped = useMemo(() => {
    const groups = new Map<string, UnifiedTransactionItem[]>();
    for (const item of items) {
      const existing = groups.get(item.date);
      if (existing) {
        existing.push(item);
      } else {
        groups.set(item.date, [item]);
      }
    }
    return Array.from(groups.entries());
  }, [items]);

  if (isLoading) {
    return <LoadingState message="Carregando movimentações..." />;
  }

  if (items.length === 0) {
    return (
      <EmptyState
        title="Nenhuma movimentação encontrada"
        description="Ajuste os filtros ou cadastre uma nova receita ou despesa para começar."
      />
    );
  }

  return (
    <GroupsContainer>
      {grouped.map(([date, groupItems]) => (
        <DateGroup key={date}>
          <DateHeader>{formatIsoDateBr(date)}</DateHeader>
          <ItemsList>
            {groupItems.map((item) => (
              <TransactionItem
                key={`${item.kind}-${item.id}`}
                item={item}
                category={categoryMap.get(item.category_id)}
                onEdit={onEdit}
                onDelete={onDelete}
              />
            ))}
          </ItemsList>
        </DateGroup>
      ))}
    </GroupsContainer>
  );
}
