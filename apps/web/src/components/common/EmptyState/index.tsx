import type { ReactNode } from 'react';
import { Inbox } from 'lucide-react';
import styled from 'styled-components';

export interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: ReactNode;
  action?: ReactNode;
}

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  gap: ${({ theme }) => theme.spacing.sm};
  padding: ${({ theme }) => theme.spacing.xl};
  border: 1px dashed ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.md};
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const Title = styled.h3`
  font-size: 1rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

const Description = styled.p`
  font-size: 0.875rem;
  max-width: 380px;
`;

export function EmptyState({ title, description, icon, action }: EmptyStateProps) {
  return (
    <Wrapper>
      <div>{icon ?? <Inbox size={32} />}</div>
      <Title>{title}</Title>
      {description && <Description>{description}</Description>}
      {action && <div>{action}</div>}
    </Wrapper>
  );
}
