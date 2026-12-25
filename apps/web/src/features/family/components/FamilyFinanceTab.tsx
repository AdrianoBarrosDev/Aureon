import { useMemo, useState } from 'react';
import {
  ArrowDownCircle,
  ArrowUpCircle,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Search,
  Wallet,
} from 'lucide-react';
import styled from 'styled-components';
import { Card } from '../../../components/common/Card';
import { EmptyState } from '../../../components/common/EmptyState';
import { LoadingState } from '../../../components/common/LoadingState';
import { OpenInvoicesTooltip } from '../../../components/common/OpenInvoicesTooltip';
import {
  SpendingAnalyticsSection,
  type SpendingAnalyticsMode,
} from '../../../components/common/SpendingAnalyticsSection';
import { formatCentsToBRL, formatIsoDateBR } from '../../dashboard/utils/formatters';
import {
  useFamilyExpenses,
  useFamilyFinanceAnalytics,
  useFamilyFinanceSummary,
  useFamilyIncomes,
} from '../hooks/useFamily';
import type { FamilyExpenseItem, FamilyIncomeItem } from '../types';

export interface FamilyFinanceTabProps {
  memberId?: string;
  privacyMode: boolean;
  onSelectMember?: (memberId?: string) => void;
}

const MONTHS = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const Stack = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};
  min-width: 0;

  ${({ theme }) => theme.media.mobile} {
    gap: ${({ theme }) => theme.spacing.md};
  }
`;

const PeriodBar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px;
`;

const MonthNav = styled.div`
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 4px 6px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const NavBtn = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: 50%;
  border: none;
  background-color: transparent;
  color: ${({ theme }) => theme.colors.textPrimary};
  cursor: pointer;

  &:hover {
    background-color: ${({ theme }) => theme.colors.surfaceElevated};
  }
`;

const MonthTitle = styled.span`
  min-width: 145px;
  text-align: center;
  font-size: 0.9375rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const SummaryGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.md};

  ${({ theme }) => theme.media.tablet} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  ${({ theme }) => theme.media.mobile} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
`;

const StatCard = styled.div`
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing.md};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.sm};
  min-width: 0;

  ${({ theme }) => theme.media.mobile} {
    padding: 12px;
    gap: 6px;
  }
`;

const StatHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 0.875rem;
  font-weight: 500;

  ${({ theme }) => theme.media.mobile} {
    font-size: 0.75rem;
  }
`;

const IconWrap = styled.span<{ $tone: 'income' | 'expense' | 'primary' | 'warning' }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: ${({ theme }) => theme.radii.sm};
  flex-shrink: 0;
  color: ${({ theme, $tone }) => theme.colors[$tone]};
  background-color: ${({ theme, $tone }) => {
    if ($tone === 'income') return theme.colors.incomeSoft;
    if ($tone === 'expense') return theme.colors.expenseSoft;
    if ($tone === 'warning') return theme.colors.warningSoft;
    return theme.colors.primarySoft;
  }};
`;

const StatValue = styled.div`
  font-size: clamp(1rem, 4.2vw, 1.5rem);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const StatSub = styled.div`
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 6px;
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const MemberRankingList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const MemberRankRow = styled.button`
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  border-radius: ${({ theme }) => theme.radii.md};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s ease;

  &:hover {
    border-color: ${({ theme }) => theme.colors.primary};
  }
`;

const RankTop = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;

  strong {
    font-size: 0.9375rem;
    color: ${({ theme }) => theme.colors.textPrimary};
  }

  span {
    font-size: 0.875rem;
    font-weight: 700;
    color: ${({ theme }) => theme.colors.expense};
    font-variant-numeric: tabular-nums;
  }
`;

const ProgressTrack = styled.div`
  width: 100%;
  height: 8px;
  border-radius: 9999px;
  background-color: ${({ theme }) => theme.colors.border};
  overflow: hidden;
`;

const ProgressFill = styled.div<{ $percent: number }>`
  height: 100%;
  width: ${({ $percent }) => `${Math.min(100, Math.max(0, $percent))}%`};
  background-color: ${({ theme }) => theme.colors.primary};
  border-radius: 9999px;
`;

const RankMeta = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const FilterToolbar = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 14px;
`;

const SegmentGroup = styled.div`
  display: inline-flex;
  gap: 4px;
  padding: 3px;
  border-radius: 10px;
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const SegmentBtn = styled.button<{ $active: boolean }>`
  border: none;
  border-radius: 7px;
  padding: 6px 12px;
  font-size: 0.8125rem;
  font-weight: 600;
  cursor: pointer;
  background-color: ${({ theme, $active }) => ($active ? theme.colors.primary : 'transparent')};
  color: ${({ theme, $active }) => ($active ? theme.colors.onPrimary : theme.colors.textSecondary)};
`;

const SearchBox = styled.div`
  position: relative;
  flex: 1 1 220px;
  max-width: 340px;

  ${({ theme }) => theme.media.mobile} {
    max-width: none;
  }

  svg {
    position: absolute;
    left: 11px;
    top: 50%;
    transform: translateY(-50%);
    color: ${({ theme }) => theme.colors.textMuted};
    pointer-events: none;
  }
`;

const SearchInput = styled.input`
  width: 100%;
  height: 38px;
  padding: 6px 12px 6px 34px;
  border-radius: ${({ theme }) => theme.radii.sm};
  border: 1px solid ${({ theme }) => theme.colors.border};
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: 0.875rem;

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.primary};
  }
`;

const TxList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
`;

const TxRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-radius: ${({ theme }) => theme.radii.md};
  background-color: ${({ theme }) => theme.colors.background};
  border: 1px solid ${({ theme }) => theme.colors.border};

  ${({ theme }) => theme.media.mobile} {
    align-items: flex-start;
  }
`;

const TxLeft = styled.div`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  min-width: 0;
  flex: 1;
`;

const TxContent = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 0;
`;

const TxTitle = styled.div`
  font-size: 0.9375rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textPrimary};
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
`;

const TxBadges = styled.div`
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const MemberBadge = styled.span`
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background-color: ${({ theme }) => theme.colors.accentSoft};
  color: ${({ theme }) => theme.colors.primary};
  font-size: 0.6875rem;
  font-weight: 700;
`;

const CategoryPill = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const ColorDot = styled.span<{ $color: string }>`
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background-color: ${({ $color }) => $color};
`;

const CardPill = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background-color: ${({ theme }) => theme.colors.primarySoft};
  color: ${({ theme }) => theme.colors.primary};
  font-size: 0.6875rem;
  font-weight: 600;
`;

const StatusPill = styled.span<{ $paid: boolean }>`
  padding: 2px 7px;
  border-radius: ${({ theme }) => theme.radii.pill};
  font-size: 0.6875rem;
  font-weight: 700;
  background-color: ${({ theme, $paid }) =>
    $paid ? theme.colors.incomeSoft : theme.colors.warningSoft};
  color: ${({ theme, $paid }) => ($paid ? theme.colors.income : theme.colors.warning)};
`;

const TxRight = styled.div`
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  gap: 3px;
  flex-shrink: 0;
`;

const TxAmount = styled.span<{ $kind: 'income' | 'expense' }>`
  font-size: 0.9375rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: ${({ theme, $kind }) => ($kind === 'income' ? theme.colors.income : theme.colors.expense)};
`;

const TxDate = styled.span`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

type UnifiedFamilyTx =
  | { kind: 'expense'; date: string; item: FamilyExpenseItem }
  | { kind: 'income'; date: string; item: FamilyIncomeItem };

function getMonthBounds(year: number, month: number): { startDate: string; endDate: string } {
  const m = String(month).padStart(2, '0');
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    startDate: `${year}-${m}-01`,
    endDate: `${year}-${m}-${String(lastDay).padStart(2, '0')}`,
  };
}

function mask(value: string, privacyMode: boolean): string {
  return privacyMode ? 'R$ ••••••' : value;
}

export function FamilyFinanceTab({ memberId, privacyMode, onSelectMember }: FamilyFinanceTabProps) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);

  const [analyticsMode, setAnalyticsMode] = useState<SpendingAnalyticsMode>('year');
  const [analyticsYear, setAnalyticsYear] = useState(now.getFullYear());
  const [analyticsMonth, setAnalyticsMonth] = useState(now.getMonth() + 1);

  const [kindFilter, setKindFilter] = useState<'all' | 'expense' | 'income'>('all');
  const [search, setSearch] = useState('');

  const bounds = useMemo(() => getMonthBounds(year, month), [year, month]);

  const summaryQuery = useFamilyFinanceSummary(year, month, memberId);
  const expensesQuery = useFamilyExpenses({
    startDate: bounds.startDate,
    endDate: bounds.endDate,
    memberId,
  });
  const incomesQuery = useFamilyIncomes({
    startDate: bounds.startDate,
    endDate: bounds.endDate,
    memberId,
  });
  const analyticsQuery = useFamilyFinanceAnalytics({
    mode: analyticsMode,
    year: analyticsYear,
    month: analyticsMonth,
    memberId,
  });

  const handleStepMonth = (delta: number) => {
    const dt = new Date(Date.UTC(year, month - 1 + delta, 1));
    setYear(dt.getUTCFullYear());
    setMonth(dt.getUTCMonth() + 1);
  };

  const unifiedList = useMemo<UnifiedFamilyTx[]>(() => {
    const list: UnifiedFamilyTx[] = [];

    if (kindFilter !== 'income') {
      for (const exp of expensesQuery.data ?? []) {
        list.push({ kind: 'expense', date: exp.expense_date, item: exp });
      }
    }
    if (kindFilter !== 'expense') {
      for (const inc of incomesQuery.data ?? []) {
        list.push({ kind: 'income', date: inc.received_date, item: inc });
      }
    }

    const q = search.trim().toLowerCase();
    const filtered = q
      ? list.filter((entry) => {
          const item = entry.item;
          return (
            item.description.toLowerCase().includes(q) ||
            item.category_name.toLowerCase().includes(q) ||
            item.member.name.toLowerCase().includes(q) ||
            item.member.username.toLowerCase().includes(q) ||
            (item.credit_card_name?.toLowerCase().includes(q) ?? false)
          );
        })
      : list;

    return filtered.sort((a, b) => {
      const dateCmp = b.date.localeCompare(a.date);
      if (dateCmp !== 0) return dateCmp;
      return b.item.created_at.localeCompare(a.item.created_at);
    });
  }, [expensesQuery.data, incomesQuery.data, kindFilter, search]);

  const summary = summaryQuery.data;
  const totalIncomes = summary?.monthly_summary.total_incomes_cents ?? 0;
  const totalPaid = summary?.monthly_summary.total_expenses_paid_cents ?? 0;
  const totalPending = summary?.monthly_summary.total_expenses_pending_cents ?? 0;
  const availableCash = summary?.available_cash.available_cash_cents ?? 0;
  const openInvoices = summary?.open_invoices_total_cents ?? 0;
  const freeAfterInvoices = availableCash - openInvoices;
  const accountExpenses = summary?.monthly_account_expenses_cents ?? 0;
  const cardExpenses = summary?.monthly_card_expenses_cents ?? 0;

  const tooltipBreakdown = (summary?.open_invoices_breakdown ?? []).map((item) => ({
    ...item,
    card_name: `${item.card_name} (${item.member.name})`,
  }));

  const spendingByMember = summary?.spending_by_member ?? [];
  const totalMemberSpending = spendingByMember.reduce((sum, m) => sum + m.total_expenses_cents, 0);

  return (
    <Stack>
      <PeriodBar>
        <MonthNav>
          <NavBtn type="button" aria-label="Mês anterior" onClick={() => handleStepMonth(-1)}>
            <ChevronLeft size={18} />
          </NavBtn>
          <MonthTitle>
            {MONTHS[month - 1]} / {year}
          </MonthTitle>
          <NavBtn type="button" aria-label="Próximo mês" onClick={() => handleStepMonth(1)}>
            <ChevronRight size={18} />
          </NavBtn>
        </MonthNav>
      </PeriodBar>

      {summaryQuery.isLoading ? (
        <LoadingState message="Carregando resumo financeiro da família..." />
      ) : (
        <SummaryGrid>
          <StatCard>
            <StatHeader>
              <span>Total Recebido</span>
              <IconWrap $tone="income">
                <ArrowUpCircle size={18} />
              </IconWrap>
            </StatHeader>
            <StatValue>{mask(formatCentsToBRL(totalIncomes), privacyMode)}</StatValue>
          </StatCard>

          <StatCard>
            <StatHeader>
              <span>Total Pago</span>
              <IconWrap $tone="expense">
                <ArrowDownCircle size={18} />
              </IconWrap>
            </StatHeader>
            <StatValue>{mask(formatCentsToBRL(totalPaid), privacyMode)}</StatValue>
            <StatSub>
              {mask(formatCentsToBRL(accountExpenses), privacyMode)} em conta •{' '}
              {mask(formatCentsToBRL(cardExpenses), privacyMode)} no cartão
            </StatSub>
          </StatCard>

          <StatCard>
            <StatHeader>
              <span>Saldo em Conta</span>
              <IconWrap $tone="primary">
                <Wallet size={18} />
              </IconWrap>
            </StatHeader>
            <StatValue>{mask(formatCentsToBRL(availableCash), privacyMode)}</StatValue>
            <StatSub>
              <span>
                Livre após faturas: {mask(formatCentsToBRL(freeAfterInvoices), privacyMode)}
              </span>
              {!privacyMode && (
                <OpenInvoicesTooltip
                  breakdown={tooltipBreakdown}
                  cashBalanceCents={availableCash}
                  openInvoicesTotalCents={openInvoices}
                  freeAfterInvoicesCents={freeAfterInvoices}
                />
              )}
            </StatSub>
          </StatCard>

          <StatCard>
            <StatHeader>
              <span>Despesas Pendentes</span>
              <IconWrap $tone="warning">
                <Clock size={18} />
              </IconWrap>
            </StatHeader>
            <StatValue>{mask(formatCentsToBRL(totalPending), privacyMode)}</StatValue>
          </StatCard>
        </SummaryGrid>
      )}

      {spendingByMember.length > 0 && (
        <Card
          title="Gastos por Membro no Mês"
          subtitle={`Distribuição entre conta e cartão em ${MONTHS[month - 1]} / ${year}`}
        >
          <MemberRankingList>
            {spendingByMember.map((entry) => {
              const pct =
                totalMemberSpending > 0
                  ? Math.round((entry.total_expenses_cents / totalMemberSpending) * 1000) / 10
                  : 0;
              return (
                <MemberRankRow
                  key={entry.member.id}
                  type="button"
                  onClick={() => onSelectMember?.(entry.member.id)}
                >
                  <RankTop>
                    <strong>
                      {entry.member.name} (@{entry.member.username})
                    </strong>
                    <span>
                      {mask(formatCentsToBRL(entry.total_expenses_cents), privacyMode)} ({pct}%)
                    </span>
                  </RankTop>
                  <ProgressTrack>
                    <ProgressFill $percent={pct} />
                  </ProgressTrack>
                  <RankMeta>
                    <span>
                      Conta: {mask(formatCentsToBRL(entry.account_expenses_cents), privacyMode)} •
                      Cartão: {mask(formatCentsToBRL(entry.card_expenses_cents), privacyMode)}
                    </span>
                    <span>
                      Receitas: {mask(formatCentsToBRL(entry.total_incomes_cents), privacyMode)}
                    </span>
                  </RankMeta>
                </MemberRankRow>
              );
            })}
          </MemberRankingList>
        </Card>
      )}

      <SpendingAnalyticsSection
        data={analyticsQuery.data}
        isLoading={analyticsQuery.isLoading}
        mode={analyticsMode}
        year={analyticsYear}
        month={analyticsMonth}
        onModeChange={setAnalyticsMode}
        onYearChange={setAnalyticsYear}
        onMonthChange={setAnalyticsMonth}
        emptyMonthlyDescription="Nenhuma despesa familiar registrada no período selecionado."
        emptyCategoryDescription="Sem gastos para consolidar por categoria."
      />

      <Card
        title="Movimentações da Família (Somente Leitura)"
        subtitle={`${unifiedList.length} lançamento(s) em ${MONTHS[month - 1]} / ${year}`}
      >
        <FilterToolbar>
          <SegmentGroup>
            <SegmentBtn
              type="button"
              $active={kindFilter === 'all'}
              onClick={() => setKindFilter('all')}
            >
              Todos
            </SegmentBtn>
            <SegmentBtn
              type="button"
              $active={kindFilter === 'expense'}
              onClick={() => setKindFilter('expense')}
            >
              Despesas
            </SegmentBtn>
            <SegmentBtn
              type="button"
              $active={kindFilter === 'income'}
              onClick={() => setKindFilter('income')}
            >
              Receitas
            </SegmentBtn>
          </SegmentGroup>

          <SearchBox>
            <Search size={15} />
            <SearchInput
              type="search"
              placeholder="Buscar por descrição, categoria, cartão ou membro..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </SearchBox>
        </FilterToolbar>

        {expensesQuery.isLoading || incomesQuery.isLoading ? (
          <LoadingState message="Carregando movimentações da família..." />
        ) : unifiedList.length === 0 ? (
          <EmptyState
            title="Nenhuma movimentação encontrada"
            description="Não há lançamentos no mês selecionado para os filtros aplicados."
          />
        ) : (
          <TxList>
            {unifiedList.map((entry) => {
              const isExpense = entry.kind === 'expense';
              const exp = isExpense ? entry.item : null;

              return (
                <TxRow key={`${entry.kind}-${entry.item.id}`}>
                  <TxLeft>
                    <IconWrap $tone={isExpense ? 'expense' : 'income'}>
                      {isExpense ? <ArrowDownCircle size={18} /> : <ArrowUpCircle size={18} />}
                    </IconWrap>
                    <TxContent>
                      <TxTitle>
                        <span>{entry.item.description}</span>
                        {exp?.installment_number && exp.installment_total && (
                          <span style={{ fontSize: '0.75rem', opacity: 0.75 }}>
                            ({exp.installment_number}/{exp.installment_total})
                          </span>
                        )}
                      </TxTitle>
                      <TxBadges>
                        <MemberBadge>{entry.item.member.name}</MemberBadge>
                        <CategoryPill>
                          <ColorDot $color={entry.item.category_color ?? '#6B7280'} />
                          {entry.item.category_name}
                        </CategoryPill>
                        {exp?.credit_card_name && (
                          <CardPill>
                            <CreditCard size={11} />
                            {exp.credit_card_name}
                            {exp.credit_card_last_four ? ` •••• ${exp.credit_card_last_four}` : ''}
                          </CardPill>
                        )}
                        {exp && (
                          <StatusPill $paid={exp.payment_status === 'paid'}>
                            {exp.payment_status === 'paid' ? 'Pago' : 'Pendente'}
                          </StatusPill>
                        )}
                      </TxBadges>
                    </TxContent>
                  </TxLeft>

                  <TxRight>
                    <TxAmount $kind={entry.kind}>
                      {privacyMode
                        ? 'R$ ••••••'
                        : `${isExpense ? '-' : '+'}${formatCentsToBRL(entry.item.amount_cents)}`}
                    </TxAmount>
                    <TxDate>{formatIsoDateBR(entry.date)}</TxDate>
                  </TxRight>
                </TxRow>
              );
            })}
          </TxList>
        )}
      </Card>
    </Stack>
  );
}
