import { ArrowDownRight, ArrowUpRight, Layers, TrendingUp, Wallet } from 'lucide-react';
import styled from 'styled-components';
import { formatCentsToBRL } from '../../schemas/investment-form.schema';
import type { PortfolioSummary } from '../../types';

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

const SummaryCard = styled.div`
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing.md};
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;

  ${({ theme }) => theme.media.mobile} {
    padding: 12px;
    gap: 6px;
  }
`;

const CardTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 0.875rem;
  font-weight: 500;

  ${({ theme }) => theme.media.mobile} {
    font-size: 0.75rem;
    line-height: 1.25;
  }
`;

const IconWrap = styled.span<{ $tone?: 'primary' | 'income' | 'expense' | 'neutral' }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: ${({ theme }) => theme.radii.sm};
  flex-shrink: 0;

  ${({ theme }) => theme.media.mobile} {
    width: 28px;
    height: 28px;
  }

  background-color: ${({ theme, $tone }) => {
    if ($tone === 'income') return theme.colors.incomeSoft;
    if ($tone === 'expense') return theme.colors.expenseSoft;
    if ($tone === 'primary') return theme.colors.primarySoft;
    return theme.colors.surfaceElevated;
  }};
  color: ${({ theme, $tone }) => {
    if ($tone === 'income') return theme.colors.income;
    if ($tone === 'expense') return theme.colors.expense;
    if ($tone === 'primary') return theme.colors.primary;
    return theme.colors.textSecondary;
  }};
`;

const ValueText = styled.div<{ $tone?: 'income' | 'expense' | 'neutral' }>`
  font-size: clamp(1rem, 4vw, 1.375rem);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
  color: ${({ theme, $tone }) => {
    if ($tone === 'income') return theme.colors.income;
    if ($tone === 'expense') return theme.colors.expense;
    return theme.colors.textPrimary;
  }};
`;

const SubText = styled.div`
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};

  ${({ theme }) => theme.media.mobile} {
    font-size: 0.75rem;
    line-height: 1.3;
  }
`;

export interface PortfolioSummaryCardsProps {
  summary: PortfolioSummary;
}

export function PortfolioSummaryCards({ summary }: PortfolioSummaryCardsProps) {
  const unrealizedPositive = summary.total_unrealized_pnl_cents >= 0;
  const totalPnlPositive = summary.total_pnl_cents >= 0;

  return (
    <Grid>
      <SummaryCard>
        <CardTop>
          <span>Valor de Mercado</span>
          <IconWrap $tone="primary">
            <TrendingUp size={16} />
          </IconWrap>
        </CardTop>
        <ValueText>{formatCentsToBRL(summary.total_market_value_cents)}</ValueText>
        <SubText>{summary.assets_count} ativo(s) em custódia</SubText>
      </SummaryCard>

      <SummaryCard>
        <CardTop>
          <span>Custo Investido (Aportes)</span>
          <IconWrap $tone="neutral">
            <Wallet size={16} />
          </IconWrap>
        </CardTop>
        <ValueText>{formatCentsToBRL(summary.total_cost_basis_cents)}</ValueText>
        <SubText>Base de custo das posições abertas</SubText>
      </SummaryCard>

      <SummaryCard>
        <CardTop>
          <span>Rentabilidade Não Realizada</span>
          <IconWrap $tone={unrealizedPositive ? 'income' : 'expense'}>
            {unrealizedPositive ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />}
          </IconWrap>
        </CardTop>
        <ValueText $tone={unrealizedPositive ? 'income' : 'expense'}>
          {formatCentsToBRL(summary.total_unrealized_pnl_cents)}
        </ValueText>
        <SubText>
          {unrealizedPositive ? '+' : ''}
          {summary.total_unrealized_pnl_percent.toFixed(2)}% sobre custo
        </SubText>
      </SummaryCard>

      <SummaryCard>
        <CardTop>
          <span>Lucro Total (Realizado + Aberto)</span>
          <IconWrap $tone={totalPnlPositive ? 'income' : 'expense'}>
            <Layers size={16} />
          </IconWrap>
        </CardTop>
        <ValueText $tone={totalPnlPositive ? 'income' : 'expense'}>
          {formatCentsToBRL(summary.total_pnl_cents)}
        </ValueText>
        <SubText>Realizado: {formatCentsToBRL(summary.total_realized_pnl_cents)}</SubText>
      </SummaryCard>
    </Grid>
  );
}
