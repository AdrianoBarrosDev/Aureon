import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import styled from 'styled-components';
import type { FinancialCategory } from '../../types';

export interface TransactionFiltersProps {
  year: number;
  month: number;
  categoryId: string;
  search: string;
  categories: FinancialCategory[];
  onYearChange: (year: number) => void;
  onMonthChange: (month: number) => void;
  onCategoryChange: (categoryId: string) => void;
  onSearchChange: (search: string) => void;
}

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

const FiltersBar = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm};
  align-items: center;

  ${({ theme }) => theme.media.mobile} {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;

const Select = styled.select<{ $fullMobile?: boolean }>`
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  color: ${({ theme }) => theme.colors.textPrimary};
  padding: 8px 12px;
  font-size: 0.875rem;
  min-width: 140px;
  max-width: 100%;

  ${({ theme }) => theme.media.tabletDown} {
    min-height: 44px;
    font-size: 1rem;
  }

  ${({ theme }) => theme.media.mobile} {
    min-width: 0;
    width: 100%;
    ${({ $fullMobile }) => ($fullMobile ? 'grid-column: 1 / -1;' : '')}
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.primary};
  }
`;

const SearchBox = styled.div`
  position: relative;
  flex: 1;
  min-width: 220px;

  ${({ theme }) => theme.media.mobile} {
    min-width: 0;
    width: 100%;
    grid-column: 1 / -1;
  }
`;

const SearchIcon = styled(Search)`
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: ${({ theme }) => theme.colors.textMuted};
  pointer-events: none;
`;

const SearchInput = styled.input`
  width: 100%;
  min-width: 0;
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  color: ${({ theme }) => theme.colors.textPrimary};
  padding: 8px 12px 8px 36px;
  font-size: 0.875rem;

  ${({ theme }) => theme.media.tabletDown} {
    min-height: 44px;
    font-size: 1rem;
  }

  &::placeholder {
    color: ${({ theme }) => theme.colors.textMuted};
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.primary};
  }
`;

export function TransactionFilters({
  year,
  month,
  categoryId,
  search,
  categories,
  onYearChange,
  onMonthChange,
  onCategoryChange,
  onSearchChange,
}: TransactionFiltersProps) {
  const [localSearch, setLocalSearch] = useState(search);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onSearchChange(localSearch);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [localSearch, onSearchChange]);

  const currentYear = new Date().getFullYear();
  const years = Array.from({ length: 7 }, (_, i) => currentYear - 3 + i);

  return (
    <FiltersBar>
      <Select
        aria-label="Filtrar por mês"
        value={month}
        onChange={(e) => onMonthChange(Number(e.target.value))}
      >
        {MONTHS.map((m) => (
          <option key={m.value} value={m.value}>
            {m.label}
          </option>
        ))}
      </Select>

      <Select
        aria-label="Filtrar por ano"
        value={year}
        onChange={(e) => onYearChange(Number(e.target.value))}
      >
        {years.map((y) => (
          <option key={y} value={y}>
            {y}
          </option>
        ))}
      </Select>

      <Select
        $fullMobile
        aria-label="Filtrar por categoria"
        value={categoryId}
        onChange={(e) => onCategoryChange(e.target.value)}
      >
        <option value="">Todas as categorias</option>
        {categories.map((cat) => (
          <option key={cat.id} value={cat.id}>
            {cat.name} ({cat.category_type === 'income' ? 'Receita' : 'Despesa'})
          </option>
        ))}
      </Select>

      <SearchBox>
        <SearchIcon size={16} />
        <SearchInput
          type="search"
          aria-label="Buscar movimentações"
          placeholder="Buscar por descrição ou observação..."
          value={localSearch}
          onChange={(e) => setLocalSearch(e.target.value)}
        />
      </SearchBox>
    </FiltersBar>
  );
}
