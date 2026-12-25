import Decimal from 'decimal.js';
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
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
import type { DashboardEvolutionResponse, DashboardPeriod } from '../../types';
import { formatCentsToBRL, formatIsoDateBR, formatPercentBR } from '../../utils/formatters';
import { PeriodFilterButtons } from '../PeriodFilterButtons';

export interface PatrimonyEvolutionChartProps {
  evolution?: DashboardEvolutionResponse;
  period: DashboardPeriod;
  onPeriodChange: (period: DashboardPeriod) => void;
  privacyMode: boolean;
  isLoading?: boolean;
}

const ChartContainer = styled.div`
  width: 100%;
  height: 300px;
  min-width: 0;

  ${({ theme }) => theme.media.mobile} {
    height: 240px;
  }
`;

const GrowthStrip = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};
  margin-bottom: ${({ theme }) => theme.spacing.md};
  padding: 10px 12px;
  background-color: ${({ theme }) => theme.colors.background};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};

  ${({ theme }) => theme.media.mobile} {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 10px;

    & > :last-child {
      grid-column: 1 / -1;
    }
  }
`;

const GrowthMetric = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
`;

const GrowthLabel = styled.span`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.textMuted};
`;

const GrowthValue = styled.span<{ $tone?: 'income' | 'expense' | 'neutral' }>`
  font-size: 0.875rem;
  font-weight: 600;
  color: ${({ theme, $tone }) => {
    if ($tone === 'income') return theme.colors.income;
    if ($tone === 'expense') return theme.colors.expense;
    return theme.colors.textPrimary;
  }};
`;

const TooltipBox = styled.div`
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  padding: 10px 12px;
  font-size: 0.8125rem;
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
  gap: 14px;
  color: ${({ $color }) => $color};
  margin-top: 2px;
`;

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    color?: string;
    payload?: { fullDate: string };
  }>;
  privacyMode: boolean;
}

function CustomTooltip({ active, payload, privacyMode }: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;

  const fullDate = payload[0]?.payload?.fullDate ?? '';
  return (
    <TooltipBox>
      <TooltipTitle>{formatIsoDateBR(fullDate)}</TooltipTitle>
      {payload.map((entry) => (
        <TooltipRow key={entry.name} $color={entry.color ?? '#112A22'}>
          <span>{entry.name}:</span>
          <strong>{privacyMode ? 'R$ ••••••' : formatCurrency(entry.value ?? 0)}</strong>
        </TooltipRow>
      ))}
    </TooltipBox>
  );
}

export function PatrimonyEvolutionChart({
  evolution,
  period,
  onPeriodChange,
  privacyMode,
  isLoading,
}: PatrimonyEvolutionChartProps) {
  const theme = useTheme();
  const isMobile = useIsMobile();

  const chartData =
    evolution?.points.map((pt) => ({
      label: pt.label,
      fullDate: pt.reference_date,
      patrimony: new Decimal(pt.total_patrimony_cents).dividedBy(100).toNumber(),
      contributions: new Decimal(pt.cumulative_contributions_cents).dividedBy(100).toNumber(),
    })) ?? [];

  const growth = evolution?.period_growth;
  const returnTone =
    growth && growth.period_return_cents >= 0 ? 'income' : ('expense' as const);

  return (
    <Card
      title="Evolução Patrimonial"
      subtitle="Patrimônio total consolidado vs. aportes acumulados"
      actions={<PeriodFilterButtons value={period} onChange={onPeriodChange} />}
    >
      {growth && (
        <GrowthStrip>
          <GrowthMetric>
            <GrowthLabel>Crescimento no período</GrowthLabel>
            <GrowthValue $tone={growth.total_growth_cents >= 0 ? 'income' : 'expense'}>
              {privacyMode ? 'R$ ••••••' : formatCentsToBRL(growth.total_growth_cents)}
            </GrowthValue>
          </GrowthMetric>
          <GrowthMetric>
            <GrowthLabel>Aporte líquido</GrowthLabel>
            <GrowthValue>
              {privacyMode ? 'R$ ••••••' : formatCentsToBRL(growth.net_contributions_cents)}
            </GrowthValue>
          </GrowthMetric>
          <GrowthMetric>
            <GrowthLabel>Rentabilidade / Ganho</GrowthLabel>
            <GrowthValue $tone={returnTone}>
              {privacyMode
                ? 'R$ ••••••'
                : `${formatCentsToBRL(growth.period_return_cents)} (${formatPercentBR(growth.period_return_percent)})`}
            </GrowthValue>
          </GrowthMetric>
        </GrowthStrip>
      )}

      {isLoading ? (
        <EmptyState
          title="Carregando evolução..."
          description="Buscando snapshots patrimoniais do período selecionado."
        />
      ) : chartData.length === 0 ? (
        <EmptyState
          title="Sem histórico suficiente"
          description="Registre receitas, despesas ou investimentos para iniciar a curva de evolução."
        />
      ) : (
        <ChartContainer>
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={chartData}
              margin={
                isMobile
                  ? { top: 8, right: 6, left: -6, bottom: 0 }
                  : { top: 8, right: 12, left: 0, bottom: 0 }
              }
            >
              <defs>
                <linearGradient id="patrimonyGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={theme.colors.primary} stopOpacity={0.35} />
                  <stop offset="95%" stopColor={theme.colors.primary} stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={theme.colors.border} vertical={false} />
              <XAxis
                dataKey="label"
                stroke={theme.colors.textSecondary}
                tick={{ fill: theme.colors.textSecondary, fontSize: isMobile ? 11 : 12 }}
                axisLine={{ stroke: theme.colors.border }}
                minTickGap={isMobile ? 20 : 12}
              />
              <YAxis
                stroke={theme.colors.textSecondary}
                tick={{ fill: theme.colors.textSecondary, fontSize: isMobile ? 11 : 12 }}
                axisLine={{ stroke: theme.colors.border }}
                tickFormatter={(val: number) =>
                  privacyMode
                    ? '•••'
                    : isMobile
                      ? formatCompactBRL(val)
                      : `R$ ${val.toLocaleString('pt-BR')}`
                }
                width={isMobile ? 58 : 84}
              />
              <Tooltip content={<CustomTooltip privacyMode={privacyMode} />} />
              <Legend wrapperStyle={{ fontSize: isMobile ? '0.75rem' : '0.875rem' }} />
              <Area
                type="monotone"
                dataKey="patrimony"
                name="Patrimônio Total"
                stroke={theme.colors.primary}
                strokeWidth={2}
                fillOpacity={1}
                fill="url(#patrimonyGradient)"
              />
              <Line
                type="monotone"
                dataKey="contributions"
                name="Aportes Acumulados"
                stroke={theme.colors.warning}
                strokeWidth={2}
                dot={false}
                strokeDasharray="4 4"
              />
            </ComposedChart>
          </ResponsiveContainer>
        </ChartContainer>
      )}
    </Card>
  );
}
