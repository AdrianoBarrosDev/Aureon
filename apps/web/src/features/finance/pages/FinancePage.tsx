import { useRef, useState } from 'react';
import { ArrowDown, Plus } from 'lucide-react';
import styled from 'styled-components';
import { Button } from '../../../components/common/Button';
import { Card } from '../../../components/common/Card';
import {
  SpendingAnalyticsSection,
  type SpendingAnalyticsMode,
} from '../../../components/common/SpendingAnalyticsSection';
import { CashFlowChart } from '../components/CashFlowChart';
import { DeleteConfirmModal } from '../components/DeleteConfirmModal';
import { ExpenseModal } from '../components/ExpenseModal';
import { FinanceSummaryCards } from '../components/FinanceSummaryCards';
import { IncomeModal } from '../components/IncomeModal';
import { TransactionFilters } from '../components/TransactionFilters';
import { TransactionList } from '../components/TransactionList';
import { useFinance, useFinanceExpenseAnalytics } from '../hooks/useFinance';
import { useFinanceMutations } from '../hooks/useFinanceMutations';
import type {
  CreateExpensePayload,
  CreateIncomePayload,
  DeleteRecurrenceScope,
  Expense,
  Income,
  UnifiedTransactionItem,
} from '../types';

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

    & > button {
      width: 100%;
    }
  }
`;

const ListStack = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
`;

const QuickFilterGroup = styled.div`
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;

  ${({ theme }) => theme.media.mobile} {
    display: flex;
    width: 100%;
  }
`;

const QuickFilterBtn = styled.button<{ $active: boolean; $variant: 'income' | 'expense' }>`
  padding: 6px 14px;
  border-radius: ${({ theme }) => theme.radii.pill};
  font-size: 0.8125rem;
  font-weight: 600;
  cursor: pointer;
  border: 1px solid
    ${({ theme, $active, $variant }) =>
      $active
        ? $variant === 'income'
          ? theme.colors.income
          : theme.colors.expense
        : theme.colors.border};
  background-color: ${({ theme, $active, $variant }) =>
    $active
      ? $variant === 'income'
        ? theme.colors.incomeSoft
        : theme.colors.expenseSoft
      : theme.colors.surface};
  color: ${({ theme, $active, $variant }) =>
    $active
      ? $variant === 'income'
        ? theme.colors.income
        : theme.colors.expense
      : theme.colors.textSecondary};
  transition: all 0.15s ease;

  ${({ theme }) => theme.media.mobile} {
    flex: 1;
    min-height: 44px;
    font-size: 0.875rem;
  }

  &:hover {
    color: ${({ theme }) => theme.colors.textPrimary};
  }
`;

const TransactionsAnchor = styled.div`
  scroll-margin-top: 16px;

  ${({ theme }) => theme.media.tabletDown} {
    scroll-margin-top: calc(72px + env(safe-area-inset-top));
  }
`;

const FloatingScrollButton = styled.button`
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: ${({ theme }) => theme.zIndex.floatingAction};
  width: 48px;
  height: 48px;
  border-radius: ${({ theme }) => theme.radii.pill};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.primary};
  color: ${({ theme }) => theme.colors.onPrimary};
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  box-shadow: 0 6px 18px rgba(17, 42, 34, 0.22);
  transition: transform 0.15s ease, background-color 0.15s ease;

  ${({ theme }) => theme.media.mobile} {
    right: 16px;
    bottom: calc(20px + env(safe-area-inset-bottom));
  }

  &:hover {
    background-color: ${({ theme }) => theme.colors.primaryHover};
    transform: translateY(2px);
  }

  &:active {
    transform: translateY(3px);
  }
`;

export function FinancePage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [categoryId, setCategoryId] = useState('');
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');

  const [analyticsMode, setAnalyticsMode] = useState<SpendingAnalyticsMode>('year');
  const [analyticsYear, setAnalyticsYear] = useState(now.getFullYear());
  const [analyticsMonth, setAnalyticsMonth] = useState(now.getMonth() + 1);

  const transactionsRef = useRef<HTMLDivElement>(null);

  const [incomeModalOpen, setIncomeModalOpen] = useState(false);
  const [editingIncome, setEditingIncome] = useState<Income | null>(null);

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);

  const [deletingItem, setDeletingItem] = useState<UnifiedTransactionItem | null>(null);

  const { categories, transactions, summary, isLoading } = useFinance({
    year,
    month,
    categoryId: categoryId || undefined,
    search,
  });

  const expenseAnalyticsQuery = useFinanceExpenseAnalytics({
    mode: analyticsMode,
    year: analyticsYear,
    ...(analyticsMode === 'month' ? { month: analyticsMonth } : {}),
  });

  const handleScrollToTransactions = () => {
    transactionsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const mutations = useFinanceMutations();

  const handleOpenNewIncome = () => {
    setEditingIncome(null);
    setIncomeModalOpen(true);
  };

  const handleOpenNewExpense = () => {
    setEditingExpense(null);
    setExpenseModalOpen(true);
  };

  const handleEdit = (item: UnifiedTransactionItem) => {
    if (item.kind === 'income' && item.rawIncome) {
      setEditingIncome(item.rawIncome);
      setIncomeModalOpen(true);
    } else if (item.kind === 'expense' && item.rawExpense) {
      setEditingExpense(item.rawExpense);
      setExpenseModalOpen(true);
    }
  };

  const handleIncomeSubmit = async (payload: CreateIncomePayload) => {
    if (editingIncome) {
      await mutations.updateIncome.mutateAsync({ id: editingIncome.id, payload });
    } else {
      await mutations.createIncome.mutateAsync(payload);
    }
  };

  const handleExpenseSubmit = async (payload: CreateExpensePayload) => {
    if (editingExpense) {
      await mutations.updateExpense.mutateAsync({ id: editingExpense.id, payload });
    } else {
      await mutations.createExpense.mutateAsync(payload);
    }
  };

  const filteredTransactions =
    typeFilter === 'all'
      ? transactions
      : transactions.filter((item) => item.kind === typeFilter);

  const handleConfirmDelete = async (scope: DeleteRecurrenceScope) => {
    if (!deletingItem) return;
    if (deletingItem.kind === 'income') {
      await mutations.deleteIncome.mutateAsync({ id: deletingItem.id, scope });
    } else {
      await mutations.deleteExpense.mutateAsync({ id: deletingItem.id, scope });
    }
  };

  return (
    <PageWrapper>
      <PageHeader>
        <TitleBlock>
          <Title>Finanças Pessoais</Title>
          <Subtitle>Controle de receitas, despesas e fluxo de caixa mensal.</Subtitle>
        </TitleBlock>

        <HeaderActions>
          <Button variant="secondary" onClick={handleOpenNewIncome}>
            <Plus size={16} />
            Nova Receita
          </Button>
          <Button onClick={handleOpenNewExpense}>
            <Plus size={16} />
            Nova Despesa
          </Button>
        </HeaderActions>
      </PageHeader>

      <FinanceSummaryCards summary={summary} />

      <CashFlowChart data={summary?.last_6_months ?? []} />

      <SpendingAnalyticsSection
        data={expenseAnalyticsQuery.data}
        isLoading={expenseAnalyticsQuery.isLoading}
        mode={analyticsMode}
        year={analyticsYear}
        month={analyticsMonth}
        onModeChange={setAnalyticsMode}
        onYearChange={setAnalyticsYear}
        onMonthChange={setAnalyticsMonth}
        emptyMonthlyDescription="Não há despesas registradas no período selecionado."
        emptyCategoryDescription="Nenhuma despesa encontrada para agrupar."
      />

      <TransactionsAnchor ref={transactionsRef}>
        <Card
          title="Movimentações"
          subtitle="Receitas e despesas filtradas por período"
          actions={
            <QuickFilterGroup role="group" aria-label="Filtro rápido por tipo">
              <QuickFilterBtn
                type="button"
                $variant="income"
                $active={typeFilter === 'income'}
                onClick={() => setTypeFilter((prev) => (prev === 'income' ? 'all' : 'income'))}
              >
                Receitas
              </QuickFilterBtn>
              <QuickFilterBtn
                type="button"
                $variant="expense"
                $active={typeFilter === 'expense'}
                onClick={() => setTypeFilter((prev) => (prev === 'expense' ? 'all' : 'expense'))}
              >
                Despesas
              </QuickFilterBtn>
            </QuickFilterGroup>
          }
        >
          <ListStack>
            <TransactionFilters
              year={year}
              month={month}
              categoryId={categoryId}
              search={search}
              categories={categories}
              onYearChange={setYear}
              onMonthChange={setMonth}
              onCategoryChange={setCategoryId}
              onSearchChange={setSearch}
            />

            <TransactionList
              items={filteredTransactions}
              categories={categories}
              isLoading={isLoading}
              onEdit={handleEdit}
              onDelete={setDeletingItem}
            />
          </ListStack>
        </Card>
      </TransactionsAnchor>

      <FloatingScrollButton
        type="button"
        aria-label="Ir para movimentações"
        title="Ir para movimentações"
        onClick={handleScrollToTransactions}
      >
        <ArrowDown size={20} />
      </FloatingScrollButton>

      <IncomeModal
        isOpen={incomeModalOpen}
        categories={categories}
        initialData={editingIncome}
        isSubmitting={mutations.createIncome.isPending || mutations.updateIncome.isPending}
        onClose={() => setIncomeModalOpen(false)}
        onSubmit={handleIncomeSubmit}
      />

      <ExpenseModal
        isOpen={expenseModalOpen}
        categories={categories}
        initialData={editingExpense}
        isSubmitting={mutations.createExpense.isPending || mutations.updateExpense.isPending}
        onClose={() => setExpenseModalOpen(false)}
        onSubmit={handleExpenseSubmit}
      />

      <DeleteConfirmModal
        isOpen={Boolean(deletingItem)}
        itemLabel={deletingItem?.description ?? ''}
        hasRecurrence={
          Boolean(deletingItem?.recurrence_rule_id) ||
          (deletingItem?.recurrence !== undefined && deletingItem.recurrence !== 'none')
        }
        isDeleting={mutations.deleteIncome.isPending || mutations.deleteExpense.isPending}
        onClose={() => setDeletingItem(null)}
        onConfirm={handleConfirmDelete}
      />
    </PageWrapper>
  );
}
