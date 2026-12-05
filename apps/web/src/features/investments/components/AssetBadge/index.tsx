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
  stock: { bg: 'rgba(59, 130, 246, 0.16)', text: '#60A5FA' },
  fii: { bg: 'rgba(16, 185, 129, 0.16)', text: '#34D399' },
  etf: { bg: 'rgba(139, 92, 246, 0.16)', text: '#A78BFA' },
  bdr: { bg: 'rgba(6, 182, 212, 0.16)', text: '#22D3EE' },
  fixed_income: { bg: 'rgba(245, 158, 11, 0.16)', text: '#FBBF24' },
  other: { bg: 'rgba(148, 163, 184, 0.16)', text: '#94A3B8' },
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
`;

export function AssetBadge({ type }: { type: AssetType }) {
  const style = COLORS[type] ?? COLORS.other;
  return (
    <Badge $bg={style.bg} $text={style.text}>
      {LABELS[type] ?? type}
    </Badge>
  );
}
