import styled, { keyframes } from 'styled-components';

const bottomSheetSlideUp = keyframes`
  from {
    transform: translateY(24px);
    opacity: 0.92;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
`;

export const ModalBackdrop = styled.div`
  position: fixed;
  inset: 0;
  z-index: ${({ theme }) => theme.zIndex.modal};
  background-color: rgba(17, 42, 34, 0.56);
  backdrop-filter: blur(2px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: ${({ theme }) => theme.spacing.md};

  ${({ theme }) => theme.media.mobile} {
    align-items: flex-end;
    padding: 0;
  }
`;

export const ModalCard = styled.div`
  width: 100%;
  max-width: 480px;
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing.lg};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
  max-height: 90vh;
  max-height: 90dvh;
  overflow-y: auto;
  overscroll-behavior: contain;
  box-shadow: 0 20px 50px rgba(17, 42, 34, 0.2);

  ${({ theme }) => theme.media.mobile} {
    position: relative;
    max-width: 100%;
    max-height: 92dvh;
    border-radius: 20px 20px 0 0;
    border-left: none;
    border-right: none;
    border-bottom: none;
    padding: 20px 16px calc(18px + env(safe-area-inset-bottom));
    animation: ${bottomSheetSlideUp} 0.22s cubic-bezier(0.22, 1, 0.36, 1);

    &::before {
      content: '';
      display: block;
      width: 36px;
      height: 4px;
      border-radius: 9999px;
      background-color: ${({ theme }) => theme.colors.border};
      margin: -8px auto 2px;
      flex-shrink: 0;
    }
  }
`;

export const ModalHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.sm};
`;

export const ModalTitle = styled.h2`
  font-size: 1.125rem;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textPrimary};
  min-width: 0;
`;

export const CloseButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: none;
  border-radius: ${({ theme }) => theme.radii.pill};
  color: ${({ theme }) => theme.colors.textSecondary};
  cursor: pointer;
  padding: 6px;
  flex-shrink: 0;
  transition:
    background-color 0.15s ease,
    color 0.15s ease;

  ${({ theme }) => theme.media.tabletDown} {
    min-width: 44px;
    min-height: 44px;
    margin: -8px -8px -8px 0;
  }

  &:hover {
    color: ${({ theme }) => theme.colors.textPrimary};
    background-color: ${({ theme }) => theme.colors.surfaceElevated};
  }
`;

export const Form = styled.form`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
`;

export const Field = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
`;

export const RowFields = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  align-items: end;
  gap: ${({ theme }) => theme.spacing.sm};

  ${({ theme }) => theme.media.mobile} {
    grid-template-columns: 1fr;
  }
`;

export const Label = styled.label`
  font-size: 0.875rem;
  font-weight: 500;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

export const Input = styled.input`
  width: 100%;
  max-width: 100%;
  min-width: 0;
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  color: ${({ theme }) => theme.colors.textPrimary};
  padding: 9px 12px;
  font-size: 0.9375rem;

  ${({ theme }) => theme.media.tabletDown} {
    min-height: 44px;
    font-size: 1rem;
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.primary};
  }
`;

export const Select = styled.select`
  width: 100%;
  max-width: 100%;
  min-width: 0;
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  color: ${({ theme }) => theme.colors.textPrimary};
  padding: 9px 12px;
  font-size: 0.9375rem;

  ${({ theme }) => theme.media.tabletDown} {
    min-height: 44px;
    font-size: 1rem;
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.primary};
  }
`;

export const Textarea = styled.textarea`
  width: 100%;
  max-width: 100%;
  min-width: 0;
  background-color: ${({ theme }) => theme.colors.surfaceElevated};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.sm};
  color: ${({ theme }) => theme.colors.textPrimary};
  padding: 9px 12px;
  font-size: 0.9375rem;
  resize: vertical;
  min-height: 70px;

  ${({ theme }) => theme.media.tabletDown} {
    font-size: 1rem;
  }

  &:focus {
    outline: none;
    border-color: ${({ theme }) => theme.colors.primary};
  }
`;

export const ErrorText = styled.span`
  font-size: 0.75rem;
  color: ${({ theme }) => theme.colors.expense};
`;

export const ModalFooter = styled.div`
  display: flex;
  justify-content: flex-end;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm};
  margin-top: ${({ theme }) => theme.spacing.xs};

  ${({ theme }) => theme.media.mobile} {
    flex-direction: column-reverse;
    margin-top: ${({ theme }) => theme.spacing.sm};

    & > button {
      width: 100%;
    }
  }
`;
