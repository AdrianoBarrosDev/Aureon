import { Briefcase, Coins, Landmark, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import styled from 'styled-components';
import { OpenInvoicesTooltip } from '../../../../components/common/OpenInvoicesTooltip';
import type { DashboardSummaryResponse } from '../../types';
import { formatCentsToBRL, formatPercentBR } from '../../utils/formatters';
import { KpiCard } from '../KpiCard';

export interface DashboardKpiCardsProps {
  summary: DashboardSummaryResponse;
  privacyMode: boolean;
}

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.md};

  ${({ theme }) => theme.media.tablet} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  ${({ theme }) => theme.media.mobile} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;
  }
`;

export function DashboardKpiCards({ summary, privacyMode }: DashboardKpiCardsProps) {
  const { patrimony, dividends, monthly_operational, portfolio_assets_count } = summary;
  const isPositivePnl = patrimony.unrealized_pnl_cents >= 0;
  const openInvoices = monthly_operational.open_invoices_total_cents ?? 0;
  const freeAfterInvoices = patrimony.cash_balance_cents - openInvoices;
  const accountExp = monthly_operational.monthly_account_expenses_cents ?? monthly_operational.total_expenses_paid_cents;
  const cardExp = monthly_operational.monthly_card_expenses_cents ?? 0;
  const totalMonthExp = accountExp + cardExp;

  return (
    <Grid>
      <KpiCard
        title="Patrimônio Total"
        value={formatCentsToBRL(patrimony.total_patrimony_cents)}
        subtitle={`Caixa + Carteira (${portfolio_assets_count} ativos)`}
        icon={<Landmark size={18} />}
        tone="primary"
        hidden={privacyMode}
      />

      <KpiCard
        title="Saldo em Conta"
        value={formatCentsToBRL(patrimony.cash_balance_cents)}
        subtitle={
          <>
            <span>Livre após faturas: {formatCentsToBRL(freeAfterInvoices)}</span>
            <OpenInvoicesTooltip
              breakdown={monthly_operational.open_invoices_breakdown}
              cashBalanceCents={patrimony.cash_balance_cents}
              openInvoicesTotalCents={openInvoices}
              freeAfterInvoicesCents={freeAfterInvoices}
            />
          </>
        }
        icon={<Wallet size={18} />}
        tone={patrimony.cash_balance_cents >= 0 ? 'neutral' : 'expense'}
        hidden={privacyMode}
      />

      <KpiCard
        title="Despesas do Mês"
        value={formatCentsToBRL(totalMonthExp)}
        subtitle={`${formatCentsToBRL(accountExp)} em conta • ${formatCentsToBRL(cardExp)} no cartão`}
        icon={<TrendingDown size={18} />}
        tone="expense"
        hidden={privacyMode}
      />

      <KpiCard
        title="Total Investido"
        value={formatCentsToBRL(patrimony.total_invested_cents)}
        subtitle={`Valor atual: ${formatCentsToBRL(patrimony.investment_value_cents)}`}
        icon={<Briefcase size={18} />}
        tone="primary"
        hidden={privacyMode}
      />

      <KpiCard
        title="Lucro/Prejuízo"
        value={formatCentsToBRL(patrimony.unrealized_pnl_cents)}
        subtitle={`Rentabilidade: ${formatPercentBR(patrimony.unrealized_pnl_percent)}`}
        icon={isPositivePnl ? <TrendingUp size={18} /> : <TrendingDown size={18} />}
        tone={isPositivePnl ? 'income' : 'expense'}
        hidden={privacyMode}
      />

      <KpiCard
        title="Dividendos do Mês"
        value={formatCentsToBRL(dividends.received_month_cents)}
        subtitle={`Previsto 30d: ${formatCentsToBRL(dividends.projected_30_days_cents)}`}
        icon={<Coins size={18} />}
        tone="warning"
        hidden={privacyMode}
      />
    </Grid>
  );
}
