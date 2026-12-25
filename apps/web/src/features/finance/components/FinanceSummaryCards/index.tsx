import Decimal from 'decimal.js';
import { ArrowDownCircle, ArrowUpCircle, Clock, Wallet } from 'lucide-react';
import styled from 'styled-components';
import { formatCurrency } from '@aureon/shared';
import { OpenInvoicesTooltip } from '../../../../components/common/OpenInvoicesTooltip';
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

const Header = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 0.875rem;
  font-weight: 500;

  ${({ theme }) => theme.media.mobile} {
    font-size: 0.75rem;
    line-height: 1.25;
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

  ${({ theme }) => theme.media.mobile} {
    width: 28px;
    height: 28px;
  }

  color: ${({ theme, $tone }) => theme.colors[$tone]};
  background-color: ${({ theme, $tone }) => {
    if ($tone === 'income') return theme.colors.incomeSoft;
    if ($tone === 'expense') return theme.colors.expenseSoft;
    if ($tone === 'warning') return theme.colors.warningSoft;
    return theme.colors.primarySoft;
  }};
`;

const SubHint = styled.div`
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px 6px;
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  line-height: 1.3;
`;

const Value = styled.div<{ $color?: string }>`
  font-size: clamp(1rem, 4.2vw, 1.5rem);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
  color: ${({ theme, $color }) => $color ?? theme.colors.textPrimary};
`;

function formatCents(cents: number): string {
  return formatCurrency(new Decimal(cents).div(100).toNumber());
}

export function FinanceSummaryCards({ summary }: FinanceSummaryCardsProps) {
  const monthly = summary?.monthly_summary;
  const totalIncomes = monthly?.total_incomes_cents ?? 0;
  const totalPaid = monthly?.total_expenses_paid_cents ?? 0;
  const totalPending = monthly?.total_expenses_pending_cents ?? 0;
  const availableCash = summary?.available_cash?.available_cash_cents ?? 0;
  const openInvoices = summary?.open_invoices_total_cents ?? 0;
  const freeAfterInvoices = availableCash - openInvoices;
  const accountExpenses = summary?.monthly_account_expenses_cents ?? totalPaid;
  const cardExpenses = summary?.monthly_card_expenses_cents ?? 0;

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
        <SubHint>
          {formatCents(accountExpenses)} em conta • {formatCents(cardExpenses)} no cartão
        </SubHint>
      </StatCard>

      <StatCard>
        <Header>
          <span>Saldo em Conta</span>
          <IconWrap $tone="primary">
            <Wallet size={18} />
          </IconWrap>
        </Header>
        <Value>{formatCents(availableCash)}</Value>
        <SubHint>
          <span>Livre após faturas: {formatCents(freeAfterInvoices)}</span>
          <OpenInvoicesTooltip
            breakdown={summary?.open_invoices_breakdown}
            cashBalanceCents={availableCash}
            openInvoicesTotalCents={openInvoices}
            freeAfterInvoicesCents={freeAfterInvoices}
          />
        </SubHint>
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
