import type { ReactNode } from 'react';
import styled from 'styled-components';

export type KpiTone = 'primary' | 'income' | 'expense' | 'warning' | 'neutral';

export interface KpiCardProps {
  title: string;
  value: string;
  subtitle?: ReactNode;
  icon: ReactNode;
  tone?: KpiTone;
  hidden?: boolean;
}

const CardBox = styled.div`
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing.md};
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;

  ${({ theme }) => theme.media.mobile} {
    padding: 12px;
    gap: 6px;
  }
`;

const TopRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
`;

const Title = styled.span`
  font-size: 0.875rem;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.textSecondary};

  ${({ theme }) => theme.media.mobile} {
    font-size: 0.75rem;
    line-height: 1.25;
  }
`;

const IconBadge = styled.span<{ $tone: KpiTone }>`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  border-radius: ${({ theme }) => theme.radii.sm};
  flex-shrink: 0;

  ${({ theme }) => theme.media.mobile} {
    width: 28px;
    height: 28px;
  }

  background-color: ${({ theme, $tone }) => {
    switch ($tone) {
      case 'income':
        return theme.colors.incomeSoft;
      case 'expense':
        return theme.colors.expenseSoft;
      case 'warning':
        return theme.colors.warningSoft;
      case 'neutral':
        return 'rgba(148, 163, 184, 0.14)';
      case 'primary':
      default:
        return theme.colors.primarySoft;
    }
  }};
  color: ${({ theme, $tone }) => {
    switch ($tone) {
      case 'income':
        return theme.colors.income;
      case 'expense':
        return theme.colors.expense;
      case 'warning':
        return theme.colors.warning;
      case 'neutral':
        return theme.colors.textSecondary;
      case 'primary':
      default:
        return theme.colors.primary;
    }
  }};
`;

const ValueText = styled.div<{ $tone: KpiTone }>`
  font-size: clamp(1rem, 4vw, 1.375rem);
  font-weight: 700;
  letter-spacing: -0.01em;
  font-variant-numeric: tabular-nums;
  color: ${({ theme, $tone }) => {
    if ($tone === 'income') return theme.colors.income;
    if ($tone === 'expense') return theme.colors.expense;
    return theme.colors.textPrimary;
  }};
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
`;

const SubText = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  flex-wrap: wrap;
  gap: 4px 6px;
  font-size: 0.8125rem;
  color: ${({ theme }) => theme.colors.textMuted};

  ${({ theme }) => theme.media.mobile} {
    font-size: 0.75rem;
    line-height: 1.3;
  }
`;

export function KpiCard({
  title,
  value,
  subtitle,
  icon,
  tone = 'primary',
  hidden = false,
}: KpiCardProps) {
  return (
    <CardBox>
      <TopRow>
        <Title>{title}</Title>
        <IconBadge $tone={tone}>{icon}</IconBadge>
      </TopRow>
      <ValueText $tone={hidden ? 'neutral' : tone}>{hidden ? 'R$ ••••••' : value}</ValueText>
      {subtitle && <SubText>{hidden ? 'Modo privacidade ativo' : subtitle}</SubText>}
    </CardBox>
  );
}
