import styled from 'styled-components';
import type { DashboardPeriod } from '../../types';

export interface PeriodFilterButtonsProps {
  value: DashboardPeriod;
  onChange: (period: DashboardPeriod) => void;
}

const PERIOD_OPTIONS: Array<{ value: DashboardPeriod; label: string }> = [
  { value: '30d', label: '30D' },
  { value: '3m', label: '3M' },
  { value: '6m', label: '6M' },
  { value: '12m', label: '1A' },
  { value: 'all', label: 'TUDO' },
];

const Group = styled.div`
  display: inline-flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
  background-color: ${({ theme }) => theme.colors.background};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  padding: 3px;

  ${({ theme }) => theme.media.mobile} {
    display: flex;
    width: 100%;
  }
`;

const FilterButton = styled.button<{ $active: boolean }>`
  border: none;
  border-radius: 4px;
  padding: 5px 10px;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;
  background-color: ${({ theme, $active }) => ($active ? theme.colors.primary : 'transparent')};
  color: ${({ theme, $active }) => ($active ? '#FFFFFF' : theme.colors.textSecondary)};

  ${({ theme }) => theme.media.mobile} {
    flex: 1;
    min-height: 38px;
    padding: 6px 8px;
    font-size: 0.8125rem;
  }

  &:hover {
    color: ${({ theme, $active }) => ($active ? '#FFFFFF' : theme.colors.textPrimary)};
  }
`;

export function PeriodFilterButtons({ value, onChange }: PeriodFilterButtonsProps) {
  return (
    <Group role="group" aria-label="Filtro de período da evolução patrimonial">
      {PERIOD_OPTIONS.map((opt) => (
        <FilterButton
          key={opt.value}
          type="button"
          $active={value === opt.value}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </FilterButton>
      ))}
    </Group>
  );
}
