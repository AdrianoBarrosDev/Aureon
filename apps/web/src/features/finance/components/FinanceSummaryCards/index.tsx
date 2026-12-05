import Decimal from 'decimal.js';
import { ArrowDownCircle, ArrowUpCircle, Clock, Wallet } from 'lucide-react';
import styled from 'styled-components';
import { formatCurrency } from '@aureon/shared';
import type { FinanceSummary } from '../../types';

export interface FinanceSummaryCardsProps {
  summary?: FinanceSummary;
}

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.md};

  ${({ theme }) => theme.media.tablet} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  ${({ theme }) => theme.media.mobile} {
    grid-template-columns: 1fr;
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
`;

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 0.875rem;
  font-weight: 500;
`;

const IconWrap = styled.span<{ $tone: 'income' | 'expense' | 'primary' | 'warning' }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: ${({ theme }) => theme.radii.sm};
  color: ${({ theme, $tone }) => theme.colors[$tone]};
  background-color: ${({ theme, $tone }) => {
    if ($tone === 'income') return theme.colors.incomeSoft;
    if ($tone === 'expense') return theme.colors.expenseSoft;
    if ($tone === 'warning') return theme.colors.warningSoft;
    return 'rgba(59, 130, 246, 0.14)';
  }};
`;

const Value = styled.div<{ $color?: string }>`
  font-size: 1.5rem;
  font-weight: 700;
  color: ${({ theme, $color }) => $color ?? theme.colors.textPrimary};
`;

function formatCents(cents: number): string {
  return formatCurrency(new Decimal(cents).div(100).toNumber());
}

export function FinanceSummaryCards({ summary }: FinanceSummaryCardsProps) {
  const monthly = summary?.monthly_summary;
  const totalIncomes = monthly?.total_incomes_cents ?? 0;
  const totalPaid = monthly?.total_expenses_paid_cents ?? 0;
  const monthlyBalance = monthly?.monthly_balance_cents ?? 0;
  const totalPending = monthly?.total_expenses_pending_cents ?? 0;

  return (
    <Grid>
      <StatCard>
        <Header>
          <span>Total Recebido</span>
          <IconWrap $tone="income">
            <ArrowUpCircle size={18} />
          </IconWrap>
        </Header>
        <Value>{formatCents(totalIncomes)}</Value>
      </StatCard>

      <StatCard>
        <Header>
          <span>Total Pago</span>
          <IconWrap $tone="expense">
            <ArrowDownCircle size={18} />
          </IconWrap>
        </Header>
        <Value>{formatCents(totalPaid)}</Value>
      </StatCard>

      <StatCard>
        <Header>
          <span>Saldo do Mês</span>
          <IconWrap $tone="primary">
            <Wallet size={18} />
          </IconWrap>
        </Header>
        <Value>{formatCents(monthlyBalance)}</Value>
      </StatCard>

      <StatCard>
        <Header>
          <span>Despesas Pendentes</span>
          <IconWrap $tone="warning">
            <Clock size={18} />
          </IconWrap>
        </Header>
        <Value>{formatCents(totalPending)}</Value>
      </StatCard>
    </Grid>
  );
}
