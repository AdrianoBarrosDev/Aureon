import Decimal from 'decimal.js';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import styled, { useTheme } from 'styled-components';
import { formatCurrency } from '@aureon/shared';
import { Card } from '../../../../components/common/Card';
import { EmptyState } from '../../../../components/common/EmptyState';
import { formatCompactBRL, useIsMobile } from '../../../../hooks/useIsMobile';
import type { MonthlyChartPoint } from '../../types';

export interface CashFlowChartProps {
  data: MonthlyChartPoint[];
}

const ChartWrapper = styled.div`
  width: 100%;
  height: 280px;

  ${({ theme }) => theme.media.mobile} {
    height: 240px;
  }
`;

const TooltipBox = styled.div`
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  padding: 10px 12px;
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const TooltipTitle = styled.div`
  font-weight: 600;
  margin-bottom: 6px;
`;

const TooltipRow = styled.div<{ $color: string }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  color: ${({ $color }) => $color};
  margin-top: 2px;
`;

interface CustomTooltipProps {
  active?: boolean;
  label?: string;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
  }>;
}

function CustomTooltip({ active, payload, label }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  return (
    <TooltipBox>
      <TooltipTitle>{label}</TooltipTitle>
      {payload.map((entry) => (
        <TooltipRow key={entry.name} $color={entry.color ?? '#112A22'}>
          <span>{entry.name}:</span>
          <strong>{formatCurrency(entry.value ?? 0)}</strong>
        </TooltipRow>
      ))}
    </TooltipBox>
  );
}

export function CashFlowChart({ data }: CashFlowChartProps) {
  const theme = useTheme();
  const isMobile = useIsMobile();

  const chartData = data.map((point) => ({
    label: point.label,
    Receitas: new Decimal(point.total_incomes_cents).div(100).toNumber(),
    Despesas: new Decimal(point.total_expenses_paid_cents).div(100).toNumber(),
  }));

  const hasData = chartData.some((item) => item.Receitas > 0 || item.Despesas > 0);

  return (
    <Card title="Receitas vs Despesas" subtitle="Comparativo dos últimos 6 meses">
      {!hasData ? (
        <EmptyState
          title="Sem movimentações no período"
          description="Adicione receitas ou despesas pagas para visualizar a evolução mensal."
        />
      ) : (
        <ChartWrapper>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={chartData}
              margin={
                isMobile
                  ? { top: 8, right: 6, left: -6, bottom: 0 }
                  : { top: 8, right: 16, left: 0, bottom: 0 }
              }
            >
              <CartesianGrid strokeDasharray="3 3" stroke={theme.colors.border} vertical={false} />
              <XAxis
                dataKey="label"
                stroke={theme.colors.textSecondary}
                fontSize={isMobile ? 11 : 12}
                minTickGap={isMobile ? 14 : 8}
              />
              <YAxis
                stroke={theme.colors.textSecondary}
                fontSize={isMobile ? 11 : 12}
                width={isMobile ? 56 : 72}
                tickFormatter={(val: number) =>
                  isMobile ? formatCompactBRL(val) : `R$ ${val.toLocaleString('pt-BR')}`
                }
              />
              <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }} />
              <Legend wrapperStyle={{ fontSize: isMobile ? '0.75rem' : '0.875rem' }} />
              <Bar dataKey="Receitas" fill={theme.colors.income} radius={[4, 4, 0, 0]} />
              <Bar dataKey="Despesas" fill={theme.colors.expense} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartWrapper>
      )}
    </Card>
  );
}
