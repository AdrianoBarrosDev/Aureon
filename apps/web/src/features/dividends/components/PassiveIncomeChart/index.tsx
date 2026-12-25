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
import { Card } from '../../../../components/common/Card';
import { EmptyState } from '../../../../components/common/EmptyState';
import { formatCompactBRL, useIsMobile } from '../../../../hooks/useIsMobile';
import { MONTH_SHORT_LABELS } from '../../constants/labels';
import { formatCentsToBRL } from '../../schemas/dividend-form.schema';
import type { MonthlyPassiveIncomeItem } from '../../types';

export interface PassiveIncomeChartProps {
  year: number;
  data: MonthlyPassiveIncomeItem[];
}

const ChartWrapper = styled.div`
  width: 100%;
  height: 290px;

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
          <strong>
            {formatCentsToBRL(
              new Decimal(entry.value ?? 0).times(100).toDecimalPlaces(0).toNumber(),
            )}
          </strong>
        </TooltipRow>
      ))}
    </TooltipBox>
  );
}

export function PassiveIncomeChart({ year, data }: PassiveIncomeChartProps) {
  const theme = useTheme();
  const isMobile = useIsMobile();

  const chartData = data.map((item) => ({
    label: MONTH_SHORT_LABELS[item.month - 1] ?? `M${item.month}`,
    Recebido: new Decimal(item.received_cents).dividedBy(100).toNumber(),
    Previsto: new Decimal(item.projected_cents).dividedBy(100).toNumber(),
  }));

  const hasData = chartData.some((item) => item.Recebido > 0 || item.Previsto > 0);

  return (
    <Card
      title={`Evolução Mensal de Proventos (${year})`}
      subtitle="Comparativo entre valores já recebidos e previstos"
    >
      {!hasData ? (
        <EmptyState
          title="Sem proventos registrados neste ano"
          description="Cadastre dividendos, JCP ou rendimentos de FIIs para acompanhar sua renda passiva mensal."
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
                interval={isMobile ? 'preserveStartEnd' : 0}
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
              <Bar dataKey="Recebido" fill={theme.colors.income} radius={[4, 4, 0, 0]} />
              <Bar dataKey="Previsto" fill={theme.colors.warning} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartWrapper>
      )}
    </Card>
  );
}
