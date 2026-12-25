import { useMemo } from 'react';
import styled from 'styled-components';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card } from './Card';
import { EmptyState } from './EmptyState';
import { LoadingState } from './LoadingState';
import { formatCompactBRL, useIsMobile } from '../../hooks/useIsMobile';

export type SpendingAnalyticsMode = 'month' | 'year';

export interface SpendingAnalyticsFilter {
  mode: SpendingAnalyticsMode;
  year: number;
  month?: number;
}

export interface SpendingCategoryBreakdown {
  category_id: string;
  category_name: string;
  category_color: string | null;
  total_cents: number;
}

export interface SpendingMonthlyPoint {
  month: string;
  total_cents: number;
  by_category: SpendingCategoryBreakdown[];
}

export interface SpendingCategoryPoint {
  category_id: string;
  category_name: string;
  category_color: string | null;
  total_cents: number;
  percentage: number;
}

export interface SpendingAnalyticsData {
  monthly_spending: SpendingMonthlyPoint[];
  category_spending: SpendingCategoryPoint[];
}

export interface SpendingAnalyticsSectionProps {
  data?: SpendingAnalyticsData;
  isLoading: boolean;
  mode: SpendingAnalyticsMode;
  year: number;
  month: number;
  onModeChange: (mode: SpendingAnalyticsMode) => void;
  onYearChange: (year: number) => void;
  onMonthChange: (month: number) => void;
  emptyMonthlyDescription?: string;
  emptyCategoryDescription?: string;
}

const AnalyticsGrid = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  gap: 16px;
  width: 100%;

  ${({ theme }) => theme.media.tabletDown} {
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

const FilterControls = styled.div`
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;

  ${({ theme }) => theme.media.mobile} {
    width: 100%;
  }
`;

const FilterGroup = styled.div`
  display: inline-flex;
  gap: 4px;
  padding: 3px;
  border-radius: 10px;
  background: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};

  ${({ theme }) => theme.media.mobile} {
    flex: 1 1 100%;
    display: flex;
  }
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

  ${({ theme }) => theme.media.mobile} {
    flex: 1;
    min-height: 40px;
    font-size: 0.875rem;
  }

  &:hover {
    color: ${({ $active, theme }) => ($active ? theme.colors.onPrimary : theme.colors.textPrimary)};
  }
`;

const FilterSelect = styled.select`
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: 8px;
  color: ${({ theme }) => theme.colors.textPrimary};
  padding: 5px 10px;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;

  ${({ theme }) => theme.media.tabletDown} {
    min-height: 44px;
    font-size: 1rem;
    padding: 8px 12px;
  }

  ${({ theme }) => theme.media.mobile} {
    flex: 1 1 120px;
    min-width: 0;
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.primary};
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

const TooltipBox = styled.div`
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  padding: 10px 12px;
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textPrimary};
  box-shadow: 0 4px 12px rgba(17, 42, 34, 0.08);
`;

const TooltipTitle = styled.div`
  font-weight: 700;
  margin-bottom: 6px;
`;

const TooltipRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-top: 3px;
`;

const TooltipLabel = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const TooltipTotal = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  margin-top: 8px;
  padding-top: 6px;
  border-top: 1px solid ${({ theme }) => theme.colors.border};
  font-weight: 700;
`;

// Mesma paleta padrão das categorias da tela de finanças (002_finance_tables.sql)
const FALLBACK_CATEGORY_COLORS = [
  '#EF4444',
  '#F59E0B',
  '#3B82F6',
  '#EC4899',
  '#8B5CF6',
  '#14B8A6',
  '#10B981',
  '#6B7280',
];

const MONTHS = [
  { value: 1, label: 'Janeiro' },
  { value: 2, label: 'Fevereiro' },
  { value: 3, label: 'Março' },
  { value: 4, label: 'Abril' },
  { value: 5, label: 'Maio' },
  { value: 6, label: 'Junho' },
  { value: 7, label: 'Julho' },
  { value: 8, label: 'Agosto' },
  { value: 9, label: 'Setembro' },
  { value: 10, label: 'Outubro' },
  { value: 11, label: 'Novembro' },
  { value: 12, label: 'Dezembro' },
];

const MODE_OPTIONS: Array<{ value: SpendingAnalyticsMode; label: string }> = [
  { value: 'month', label: 'Por Mês' },
  { value: 'year', label: 'Por Ano' },
];

function resolveCategoryColor(color: string | null | undefined, index: number): string {
  if (color && color.trim().length > 0) {
    return color;
  }
  return FALLBACK_CATEGORY_COLORS[index % FALLBACK_CATEGORY_COLORS.length] ?? '#6B7280';
}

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

interface MonthlyTooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
}

interface MonthlyCustomTooltipProps {
  active?: boolean;
  label?: string;
  payload?: MonthlyTooltipPayloadItem[];
}

function MonthlyCustomTooltip({ active, payload, label }: MonthlyCustomTooltipProps) {
  if (!active || !payload || payload.length === 0) {
    return null;
  }

  const nonZeroEntries = payload.filter((entry) => Number(entry.value ?? 0) > 0);
  if (nonZeroEntries.length === 0) {
    return null;
  }

  const totalReais = nonZeroEntries.reduce((sum, entry) => sum + Number(entry.value ?? 0), 0);

  return (
    <TooltipBox>
      <TooltipTitle>{label}</TooltipTitle>
      {nonZeroEntries.map((entry) => (
        <TooltipRow key={entry.name}>
          <TooltipLabel>
            <ColorDot $color={entry.color ?? '#6B7280'} />
            <span>{entry.name}</span>
          </TooltipLabel>
          <strong>{formatCentsToBRL(Number(entry.value ?? 0) * 100)}</strong>
        </TooltipRow>
      ))}
      <TooltipTotal>
        <span>Total</span>
        <span>{formatCentsToBRL(totalReais * 100)}</span>
      </TooltipTotal>
    </TooltipBox>
  );
}

/**
 * Seção compartilhada de analytics de gastos (Gastos por Mês empilhado por categoria + Gastos por Categoria).
 */
export function SpendingAnalyticsSection({
  data,
  isLoading,
  mode,
  year,
  month,
  onModeChange,
  onYearChange,
  onMonthChange,
  emptyMonthlyDescription = 'Não há despesas registradas no período selecionado.',
  emptyCategoryDescription = 'Nenhuma despesa encontrada para agrupar.',
}: SpendingAnalyticsSectionProps) {
  const isMobile = useIsMobile();
  const currentYear = new Date().getFullYear();

  const years = useMemo(
    () => Array.from({ length: 7 }, (_, i) => currentYear - 3 + i),
    [currentYear],
  );

  const categoryData = useMemo(
    () =>
      (data?.category_spending ?? []).map((item, idx) => ({
        ...item,
        color: resolveCategoryColor(item.category_color, idx),
        value: item.total_cents / 100,
      })),
    [data?.category_spending],
  );

  const monthlyData = useMemo(
    () =>
      (data?.monthly_spending ?? []).map((item) => {
        const row: Record<string, string | number> = {
          label: formatMonthLabel(item.month),
          total: item.total_cents / 100,
        };
        for (const cat of categoryData) {
          row[cat.category_id] = 0;
        }
        for (const breakdown of item.by_category) {
          row[breakdown.category_id] = breakdown.total_cents / 100;
        }
        return row;
      }),
    [data?.monthly_spending, categoryData],
  );

  const hasMonthlyData = monthlyData.some((item) => Number(item.total) > 0);

  return (
    <AnalyticsGrid>
      <Card>
        <CardHeader>
          <CardTitle>Gastos por Mês</CardTitle>
          <FilterControls>
            <FilterGroup>
              {MODE_OPTIONS.map((opt) => (
                <FilterButton
                  key={opt.value}
                  type="button"
                  $active={mode === opt.value}
                  onClick={() => onModeChange(opt.value)}
                >
                  {opt.label}
                </FilterButton>
              ))}
            </FilterGroup>

            {mode === 'month' && (
              <FilterSelect
                aria-label="Selecionar mês"
                value={month}
                onChange={(e) => onMonthChange(Number(e.target.value))}
              >
                {MONTHS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </FilterSelect>
            )}

            <FilterSelect
              aria-label="Selecionar ano"
              value={year}
              onChange={(e) => onYearChange(Number(e.target.value))}
            >
              {years.map((y) => (
                <option key={y} value={y}>
                  {y}
                </option>
              ))}
            </FilterSelect>
          </FilterControls>
        </CardHeader>

        {isLoading ? (
          <LoadingState message="Carregando histórico..." />
        ) : !hasMonthlyData ? (
          <EmptyState title="Sem gastos no período" description={emptyMonthlyDescription} />
        ) : (
          <div style={{ width: '100%', height: isMobile ? 250 : 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyData}
                margin={
                  isMobile
                    ? { top: 8, right: 6, left: -6, bottom: 0 }
                    : { top: 8, right: 8, left: 0, bottom: 0 }
                }
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148, 163, 184, 0.25)" />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: isMobile ? 11 : 12 }}
                  minTickGap={isMobile ? 18 : 8}
                />
                <YAxis
                  tick={{ fontSize: isMobile ? 11 : 12 }}
                  width={isMobile ? 56 : 74}
                  tickFormatter={(v: number) =>
                    isMobile ? formatCompactBRL(v) : `R$ ${v.toLocaleString('pt-BR')}`
                  }
                />
                <Tooltip
                  content={<MonthlyCustomTooltip />}
                  cursor={{ fill: 'rgba(148, 163, 184, 0.08)' }}
                />
                <Legend wrapperStyle={{ fontSize: '0.75rem', paddingTop: 8 }} />
                {categoryData.map((cat) => (
                  <Bar
                    key={cat.category_id}
                    dataKey={cat.category_id}
                    name={cat.category_name}
                    stackId="spending"
                    fill={cat.color}
                    maxBarSize={52}
                  />
                ))}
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
          <EmptyState title="Sem categorias" description={emptyCategoryDescription} />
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
                    {categoryData.map((entry) => (
                      <Cell key={entry.category_id} fill={entry.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    formatter={(value: unknown) => formatCentsToBRL(Number(value) * 100)}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <LegendList>
              {categoryData.map((item) => (
                <LegendItem key={item.category_id}>
                  <LegendLeft>
                    <ColorDot $color={item.color} />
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
