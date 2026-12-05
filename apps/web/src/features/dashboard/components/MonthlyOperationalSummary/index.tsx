import { ArrowDownCircle, ArrowUpCircle, Clock, Scale } from 'lucide-react';
import styled from 'styled-components';
import { Card } from '../../../../components/common/Card';
import type { DashboardSummaryResponse } from '../../types';
import { formatCentsToBRL } from '../../utils/formatters';

export interface MonthlyOperationalSummaryProps {
  monthly: DashboardSummaryResponse['monthly_operational'];
  privacyMode: boolean;
}

const MONTH_NAMES = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

const Rows = styled.div`
  display: flex;
  flex-direction: column;
  gap: 12px;
`;

const Row = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 12px;
  background-color: ${({ theme }) => theme.colors.background};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
`;

const LabelGroup = styled.div<{ $color: string }>`
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textSecondary};

  svg {
    color: ${({ $color }) => $color};
    flex-shrink: 0;
  }
`;

const Value = styled.span<{ $tone?: 'income' | 'expense' | 'warning' | 'neutral' }>`
  font-size: 0.9375rem;
  font-weight: 600;
  color: ${({ theme, $tone }) => {
    if ($tone === 'income') return theme.colors.income;
    if ($tone === 'expense') return theme.colors.expense;
    if ($tone === 'warning') return theme.colors.warning;
    return theme.colors.textPrimary;
  }};
`;

export function MonthlyOperationalSummary({
  monthly,
  privacyMode,
}: MonthlyOperationalSummaryProps) {
  const monthLabel = `${MONTH_NAMES[monthly.month - 1] ?? monthly.month}/${monthly.year}`;
  const isPositiveBalance = monthly.monthly_balance_cents >= 0;

  return (
    <Card title="Resumo Operacional do Mês" subtitle={`Competência: ${monthLabel}`}>
      <Rows>
        <Row>
          <LabelGroup $color="#10B981">
            <ArrowUpCircle size={17} />
            <span>Receitas Recebidas</span>
          </LabelGroup>
          <Value $tone="income">
            {privacyMode ? 'R$ ••••••' : formatCentsToBRL(monthly.total_incomes_cents)}
          </Value>
        </Row>

        <Row>
          <LabelGroup $color="#EF4444">
            <ArrowDownCircle size={17} />
            <span>Despesas Pagas</span>
          </LabelGroup>
          <Value $tone="expense">
            {privacyMode ? 'R$ ••••••' : formatCentsToBRL(monthly.total_expenses_paid_cents)}
          </Value>
        </Row>

        <Row>
          <LabelGroup $color="#F59E0B">
            <Clock size={17} />
            <span>Despesas Pendentes</span>
          </LabelGroup>
          <Value $tone="warning">
            {privacyMode ? 'R$ ••••••' : formatCentsToBRL(monthly.total_expenses_pending_cents)}
          </Value>
        </Row>

        <Row>
          <LabelGroup $color="#3B82F6">
            <Scale size={17} />
            <span>Saldo Operacional</span>
          </LabelGroup>
          <Value $tone={isPositiveBalance ? 'income' : 'expense'}>
            {privacyMode ? 'R$ ••••••' : formatCentsToBRL(monthly.monthly_balance_cents)}
          </Value>
        </Row>
      </Rows>
    </Card>
  );
}
