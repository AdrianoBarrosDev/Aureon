import { Loader2 } from 'lucide-react';
import styled, { keyframes } from 'styled-components';

export interface LoadingStateProps {
  message?: string;
}

const spin = keyframes`
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
`;

const Wrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.sm};
  padding: ${({ theme }) => theme.spacing.xl};
  color: ${({ theme }) => theme.colors.textSecondary};
`;

const Spinner = styled(Loader2)`
  animation: ${spin} 1s linear infinite;
  color: ${({ theme }) => theme.colors.primary};
`;

export function LoadingState({ message = 'Carregando...' }: LoadingStateProps) {
  return (
    <Wrapper role="status" aria-live="polite">
      <Spinner size={28} />
      <span>{message}</span>
    </Wrapper>
  );
}
