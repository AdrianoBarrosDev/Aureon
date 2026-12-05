import { CalendarClock, Coins, TrendingUp } from 'lucide-react';
import styled from 'styled-components';
import { formatCentsToBRL } from '../../schemas/dividend-form.schema';
import type { PassiveIncomeAggregationResult } from '../../types';

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.md};

  ${({ theme }) => theme.media.tablet} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  ${({ theme }) => theme.media.mobile} {
    grid-template-columns: 1fr;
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
`;

const CardTop = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  color: ${({ theme }) => theme.colors.textSecondary};
  font-size: 0.875rem;
  font-weight: 500;
`;

const IconWrap = styled.span<{ $tone: 'income' | 'primary' | 'warning' }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: ${({ theme }) => theme.radii.sm};
  background-color: ${({ theme, $tone }) => {
    if ($tone === 'income') return theme.colors.incomeSoft;
    if ($tone === 'warning') return theme.colors.warningSoft;
    return 'rgba(59, 130, 246, 0.14)';
  }};
  color: ${({ theme, $tone }) => {
    if ($tone === 'income') return theme.colors.income;
    if ($tone === 'warning') return theme.colors.warning;
    return theme.colors.primary;
  }};
`;

const ValueText = styled.div<{ $tone?: 'income' | 'warning' | 'neutral' }>`
  font-size: 1.5rem;
  font-weight: 700;
  color: ${({ theme, $tone }) => {
    if ($tone === 'income') return theme.colors.income;
    if ($tone === 'warning') return theme.colors.warning;
    return theme.colors.textPrimary;
  }};
`;

const SubText = styled.div`
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

export interface DividendsSummaryCardsProps {
  metrics: PassiveIncomeAggregationResult;
}

export function DividendsSummaryCards({ metrics }: DividendsSummaryCardsProps) {
  return (
    <Grid>
      <SummaryCard>
        <CardTop>
          <span>Recebido em {metrics.year}</span>
          <IconWrap $tone="income">
            <Coins size={16} />
          </IconWrap>
        </CardTop>
        <ValueText $tone="income">
          {formatCentsToBRL(metrics.total_received_year_cents)}
        </ValueText>
        <SubText>
          No mês atual: {formatCentsToBRL(metrics.total_received_month_cents)}
        </SubText>
      </SummaryCard>

      <SummaryCard>
        <CardTop>
          <span>Média Mensal Recebida</span>
          <IconWrap $tone="primary">
            <TrendingUp size={16} />
          </IconWrap>
        </CardTop>
        <ValueText>{formatCentsToBRL(metrics.monthly_average_cents)}</ValueText>
        <SubText>Baseado apenas em proventos efetivamente pagos</SubText>
      </SummaryCard>

      <SummaryCard>
        <CardTop>
          <span>Próximos Recebimentos (Previsto)</span>
          <IconWrap $tone="warning">
            <CalendarClock size={16} />
          </IconWrap>
        </CardTop>
        <ValueText $tone="warning">
          {formatCentsToBRL(metrics.total_projected_cents)}
        </ValueText>
        <SubText>
          30 dias: {formatCentsToBRL(metrics.projected_30_days_cents)} • 60 dias:{' '}
          {formatCentsToBRL(metrics.projected_60_days_cents)}
        </SubText>
      </SummaryCard>
    </Grid>
  );
}
