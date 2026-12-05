import Decimal from 'decimal.js';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import styled from 'styled-components';
import { formatCurrency } from '@aureon/shared';
import { Card } from '../../../../components/common/Card';
import { EmptyState } from '../../../../components/common/EmptyState';
import type { DashboardAllocationItem } from '../../types';
import { formatCentsToBRL } from '../../utils/formatters';

export interface AssetAllocationChartProps {
  allocation: DashboardAllocationItem[];
  privacyMode: boolean;
}

const COLORS: Record<string, string> = {
  cash: '#06B6D4',
  stock: '#3B82F6',
  fii: '#10B981',
  etf: '#8B5CF6',
  fixed_income: '#F59E0B',
  crypto: '#EC4899',
  bdr: '#6366F1',
  other: '#94A3B8',
};

const ContentLayout = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
`;

const ChartBox = styled.div`
  width: 100%;
  height: 220px;
  min-width: 0;
`;

const LegendList = styled.ul`
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: 0;
  padding: 0;
`;

const LegendItem = styled.li`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.875rem;
`;

const LegendLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const ColorDot = styled.span<{ $color: string }>`
  width: 10px;
  height: 10px;
  border-radius: 9999px;
  background-color: ${({ $color }) => $color};
  flex-shrink: 0;
`;

const LegendRight = styled.div`
  display: flex;
  align-items: center;
  gap: 10px;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const TooltipBox = styled.div`
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  padding: 8px 12px;
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

interface CustomTooltipProps {
  active?: boolean;
  payload?: Array<{
    name?: string;
    value?: number;
    payload?: { percentage: number };
  }>;
  privacyMode: boolean;
}

function CustomTooltip({ active, payload, privacyMode }: CustomTooltipProps) {
  const item = payload?.[0];
  if (!active || !item) return null;
  return (
    <TooltipBox>
      <div>
        <strong>{item.name}</strong>
      </div>
      <div>
        {privacyMode ? 'R$ ••••••' : formatCurrency(item.value ?? 0)} (
        {item.payload?.percentage.toFixed(1)}%)
      </div>
    </TooltipBox>
  );
}

export function AssetAllocationChart({ allocation, privacyMode }: AssetAllocationChartProps) {
  const chartData = allocation.map((item) => ({
    name: item.label,
    category: item.category,
    value: new Decimal(item.value_cents).dividedBy(100).toNumber(),
    value_cents: item.value_cents,
    percentage: item.percentage,
  }));

  return (
    <Card title="Alocação Patrimonial" subtitle="Distribuição entre caixa e classes de ativos">
      {chartData.length === 0 ? (
        <EmptyState
          title="Sem alocação registrada"
          description="Adicione saldo em caixa ou ativos em custódia para visualizar a distribuição."
        />
      ) : (
        <ContentLayout>
          <ChartBox>
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={58}
                  outerRadius={86}
                  paddingAngle={2}
                >
                  {chartData.map((entry) => (
                    <Cell
                      key={entry.category}
                      fill={COLORS[entry.category] ?? '#94A3B8'}
                      stroke="transparent"
                    />
                  ))}
                </Pie>
                <Tooltip content={<CustomTooltip privacyMode={privacyMode} />} />
              </PieChart>
            </ResponsiveContainer>
          </ChartBox>

          <LegendList>
            {allocation.map((item) => (
              <LegendItem key={item.category}>
                <LegendLeft>
                  <ColorDot $color={COLORS[item.category] ?? '#94A3B8'} />
                  <span>{item.label}</span>
                </LegendLeft>
                <LegendRight>
                  <span>{privacyMode ? 'R$ ••••••' : formatCentsToBRL(item.value_cents)}</span>
                  <strong>{item.percentage.toFixed(1)}%</strong>
                </LegendRight>
              </LegendItem>
            ))}
          </LegendList>
        </ContentLayout>
      )}
    </Card>
  );
}
