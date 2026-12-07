import { useState } from 'react';
import {
  SpendingAnalyticsSection,
  type SpendingAnalyticsMode,
} from '../../../components/common/SpendingAnalyticsSection';
import { useCreditCardAnalytics } from '../hooks/useCreditCards';

interface CreditCardAnalyticsSectionProps {
  cardId: string;
}

export function CreditCardAnalyticsSection({ cardId }: CreditCardAnalyticsSectionProps) {
  const now = new Date();
  const [mode, setMode] = useState<SpendingAnalyticsMode>('year');
  const [year, setYear] = useState<number>(now.getFullYear());
  const [month, setMonth] = useState<number>(now.getMonth() + 1);

  const { data, isLoading } = useCreditCardAnalytics(cardId, {
    mode,
    year,
    ...(mode === 'month' ? { month } : {}),
  });

  return (
    <SpendingAnalyticsSection
      data={data}
      isLoading={isLoading}
      mode={mode}
      year={year}
      month={month}
      onModeChange={setMode}
      onYearChange={setYear}
      onMonthChange={setMonth}
      emptyMonthlyDescription="Não há despesas registradas para este cartão no período selecionado."
      emptyCategoryDescription="Nenhuma despesa encontrada para agrupar."
    />
  );
}
