import styled from 'styled-components';
import type { AssetType } from '../../types';

const LABELS: Record<AssetType, string> = {
  stock: 'Ação',
  fii: 'FII',
  etf: 'ETF',
  bdr: 'BDR',
  fixed_income: 'Renda Fixa',
  other: 'Outro',
};

const COLORS: Record<AssetType, { bg: string; text: string }> = {
  stock: { bg: 'rgba(19, 60, 46, 0.12)', text: '#133C2E' },
  fii: { bg: 'rgba(22, 163, 74, 0.12)', text: '#15803D' },
  etf: { bg: 'rgba(124, 58, 237, 0.12)', text: '#6D28D9' },
  bdr: { bg: 'rgba(13, 148, 136, 0.12)', text: '#0F766E' },
  fixed_income: { bg: 'rgba(217, 119, 6, 0.14)', text: '#B45309' },
  other: { bg: 'rgba(90, 110, 101, 0.14)', text: '#475569' },
};

const Badge = styled.span<{ $bg: string; $text: string }>`
  display: inline-flex;
  align-items: center;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 0.75rem;
  font-weight: 600;
  background-color: ${({ $bg }) => $bg};
  color: ${({ $text }) => $text};
  white-space: nowrap;
  flex-shrink: 0;
`;

export function AssetBadge({ type }: { type: AssetType }) {
  const style = COLORS[type] ?? COLORS.other;
  return (
    <Badge $bg={style.bg} $text={style.text}>
      {LABELS[type] ?? type}
    </Badge>
  );
}
