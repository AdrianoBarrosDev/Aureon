import { useState } from 'react';
import styled from 'styled-components';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card } from '../../../components/common/Card';
import { EmptyState } from '../../../components/common/EmptyState';
import { LoadingState } from '../../../components/common/LoadingState';
import { useCreditCardAnalytics } from '../hooks/useCreditCards';
import type { CreditCardAnalyticsRange } from '../types';

const AnalyticsGrid = styled.div`
  display: grid;
  grid-template-columns: 2fr 1fr;
  gap: 16px;
  width: 100%;

  @media (max-width: 1024px) {
    grid-template-columns: 1fr;
  }
`;

const CardHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 16px;
`;

const CardTitle = styled.h3`
  margin: 0;
  font-size: 1rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const FilterGroup = styled.div`
  display: inline-flex;
  gap: 4px;
  padding: 3px;
  border-radius: 10px;
  background: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
`;

const FilterButton = styled.button<{ $active: boolean }>`
  border: none;
  border-radius: 7px;
  padding: 5px 10px;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.15s ease;
  background: ${({ $active, theme }) => ($active ? theme.colors.primary : 'transparent')};
  color: ${({ $active, theme }) => ($active ? theme.colors.onPrimary : theme.colors.textSecondary)};

  &:hover {
    color: ${({ $active, theme }) => ($active ? theme.colors.onPrimary : theme.colors.textPrimary)};
  }
`;

const LegendList = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-top: 12px;
`;

const LegendItem = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.8125rem;
`;

const LegendLeft = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const ColorDot = styled.span<{ $color: string }>`
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: ${({ $color }) => $color};
  flex-shrink: 0;
`;

const LegendRight = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  color: ${({ theme }) => theme.colors.textSecondary};
  white-space: nowrap;
`;

const CHART_COLORS = [
  '#133C2E',
  '#2E7D5B',
  '#65A30D',
  '#0EA5E9',
  '#F59E0B',
  '#EF4444',
  '#8B5CF6',
  '#EC4899',
];

const RANGE_OPTIONS: Array<{ value: CreditCardAnalyticsRange; label: string }> = [
  { value: '1m', label: '1 mês' },
  { value: '6m', label: '6 meses' },
  { value: '1y', label: '1 ano' },
  { value: 'all', label: 'Tudo' },
];

function formatCentsToBRL(cents: number): string {
  return (cents / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

function formatMonthLabel(month: string): string {
  const [year, m] = month.split('-');
  if (!year || !m) return month;
  const names = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
  const idx = Number(m) - 1;
  return `${names[idx] ?? m}/${year.slice(2)}`;
}

interface CreditCardAnalyticsSectionProps {
  cardId: string;
}

export function CreditCardAnalyticsSection({ cardId }: CreditCardAnalyticsSectionProps) {
  const [range, setRange] = useState<CreditCardAnalyticsRange>('6m');
  const { data, isLoading } = useCreditCardAnalytics(cardId, range);

  const monthlyData = (data?.monthly_spending ?? []).map((item) => ({
    ...item,
    label: formatMonthLabel(item.month),
    value: item.total_cents / 100,
  }));

  const categoryData = (data?.category_spending ?? []).map((item) => ({
    ...item,
    value: item.total_cents / 100,
  }));

  return (
    <AnalyticsGrid>
      <Card>
        <CardHeader>
          <CardTitle>Gastos por Mês</CardTitle>
          <FilterGroup>
            {RANGE_OPTIONS.map((opt) => (
              <FilterButton
                key={opt.value}
                type="button"
                $active={range === opt.value}
                onClick={() => setRange(opt.value)}
              >
                {opt.label}
              </FilterButton>
            ))}
          </FilterGroup>
        </CardHeader>

        {isLoading ? (
          <LoadingState message="Carregando histórico..." />
        ) : monthlyData.length === 0 ? (
          <EmptyState
            title="Sem gastos no período"
            description="Não há despesas registradas para este cartão no período selecionado."
          />
        ) : (
          <div style={{ width: '100%', height: 260 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.25)" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis
                  tick={{ fontSize: 12 }}
                  tickFormatter={(v: number) => `R$ ${v.toLocaleString('pt-BR')}`}
                />
                <Tooltip
                  formatter={(value: unknown) => [formatCentsToBRL(Number(value) * 100), 'Gasto']}
                />
                <Bar dataKey="value" fill="#133C2E" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Gastos por Categoria</CardTitle>
        </CardHeader>

        {isLoading ? (
          <LoadingState message="Carregando categorias..." />
        ) : categoryData.length === 0 ? (
          <EmptyState
            title="Sem categorias"
            description="Nenhuma despesa encontrada para agrupar."
          />
        ) : (
          <>
            <div style={{ width: '100%', height: 200 }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="value"
                    nameKey="category_name"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={2}
                  >
                    {categoryData.map((entry, idx) => (
                      <Cell
                        key={entry.category_id}
                        fill={CHART_COLORS[idx % CHART_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: unknown) => formatCentsToBRL(Number(value) * 100)}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <LegendList>
              {categoryData.map((item, idx) => (
                <LegendItem key={item.category_id}>
                  <LegendLeft>
                    <ColorDot $color={CHART_COLORS[idx % CHART_COLORS.length] ?? '#133C2E'} />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {item.category_name}
                    </span>
                  </LegendLeft>
                  <LegendRight>
                    <strong>{formatCentsToBRL(item.total_cents)}</strong>
                    <span>({item.percentage}%)</span>
                  </LegendRight>
                </LegendItem>
              ))}
            </LegendList>
          </>
        )}
      </Card>
    </AnalyticsGrid>
  );
}
