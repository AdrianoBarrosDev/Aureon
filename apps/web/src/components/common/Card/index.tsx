import type { ReactNode } from 'react';
import styled from 'styled-components';

export interface CardProps {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
}

const CardContainer = styled.section`
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  box-shadow: ${({ theme }) => theme.shadows.card};
  padding: ${({ theme }) => theme.spacing.lg};
  min-width: 0;

  ${({ theme }) => theme.media.mobile} {
    padding: ${({ theme }) => theme.spacing.md};
    border-radius: ${({ theme }) => theme.radii.md};
  }
`;

const CardHeader = styled.header`
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.md};
  margin-bottom: ${({ theme }) => theme.spacing.md};
`;

const CardHeaderText = styled.div`
  min-width: 0;
  flex: 1 1 200px;
`;

const CardHeaderActions = styled.div`
  flex-shrink: 0;
  max-width: 100%;

  ${({ theme }) => theme.media.mobile} {
    width: 100%;
  }
`;

const CardBody = styled.div`
  min-width: 0;
`;

const CardTitle = styled.h2`
  font-size: 1.125rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textPrimary};

  ${({ theme }) => theme.media.mobile} {
    font-size: 1.0625rem;
  }
`;

const CardSubtitle = styled.p`
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  margin-top: 2px;

  ${({ theme }) => theme.media.mobile} {
    font-size: 0.8125rem;
  }
`;

export function Card({ title, subtitle, actions, children }: CardProps) {
  return (
    <CardContainer>
      {(title || subtitle || actions) && (
        <CardHeader>
          <CardHeaderText>
            {title && <CardTitle>{title}</CardTitle>}
            {subtitle && <CardSubtitle>{subtitle}</CardSubtitle>}
          </CardHeaderText>
          {actions && <CardHeaderActions>{actions}</CardHeaderActions>}
        </CardHeader>
      )}
      <CardBody>{children}</CardBody>
    </CardContainer>
  );
}
