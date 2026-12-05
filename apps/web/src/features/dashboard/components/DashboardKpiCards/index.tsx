import { Briefcase, Coins, Landmark, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import styled from 'styled-components';
import type { DashboardSummaryResponse } from '../../types';
import { formatCentsToBRL, formatPercentBR } from '../../utils/formatters';
import { KpiCard } from '../KpiCard';

export interface DashboardKpiCardsProps {
  summary: DashboardSummaryResponse;
  privacyMode: boolean;
}

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.md};

  @media (max-width: 1280px) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  ${({ theme }) => theme.media.tablet} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  ${({ theme }) => theme.media.mobile} {
    grid-template-columns: 1fr;
  }
`;

export function DashboardKpiCards({ summary, privacyMode }: DashboardKpiCardsProps) {
  const { patrimony, dividends, portfolio_assets_count } = summary;
  const isPositivePnl = patrimony.unrealized_pnl_cents >= 0;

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
        title="Saldo Disponível"
        value={formatCentsToBRL(patrimony.cash_balance_cents)}
        subtitle="Caixa consolidado"
        icon={<Wallet size={18} />}
        tone={patrimony.cash_balance_cents >= 0 ? 'neutral' : 'expense'}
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
        title="Lucro/Prejuízo da Carteira"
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
