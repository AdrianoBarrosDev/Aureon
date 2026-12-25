import styled from 'styled-components';

export const AuthScreen = styled.main`
  min-height: 100vh;
  min-height: 100dvh;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: calc(16px + env(safe-area-inset-top)) 16px calc(16px + env(safe-area-inset-bottom));
  background: radial-gradient(
    circle at top right,
    ${({ theme }) => theme.colors.accentSoft} 0%,
    ${({ theme }) => theme.colors.background} 55%
  );
`;

export const AuthCard = styled.section`
  width: 100%;
  max-width: 440px;
  background-color: ${({ theme }) => theme.colors.surface};
  border: 1px solid ${({ theme }) => theme.colors.border};
  border-radius: ${({ theme }) => theme.radii.lg};
  box-shadow: 0 12px 32px rgba(17, 42, 34, 0.08);
  padding: ${({ theme }) => theme.spacing.xl};
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.lg};

  ${({ theme }) => theme.media.mobile} {
    padding: 20px 16px;
    gap: ${({ theme }) => theme.spacing.md};
  }
`;

export const AuthBrand = styled.div`
  display: flex;
  flex-direction: column;
  gap: 6px;
`;

export const AuthBrandTitle = styled.div`
  display: inline-flex;
  align-items: center;
  font-size: 1.5rem;
  font-weight: 800;
  letter-spacing: 0.05em;
  color: ${({ theme }) => theme.colors.primary};
`;

export const AuthBrandDot = styled.span`
  display: inline-block;
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background-color: ${({ theme }) => theme.colors.accent};
  margin-left: 5px;
`;

export const AuthHeading = styled.h1`
  font-size: 1.25rem;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
  margin-top: 4px;
`;

export const AuthSubtitle = styled.p`
  font-size: 0.9375rem;
  color: ${({ theme }) => theme.colors.textSecondary};
`;

export const AuthForm = styled.form`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
`;

export const PasswordInputWrapper = styled.div`
  position: relative;
  display: flex;
  align-items: center;

  input {
    width: 100%;
    padding-right: 48px;
  }
`;

export const TogglePasswordButton = styled.button`
  position: absolute;
  right: 4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  border: none;
  background: transparent;
  color: ${({ theme }) => theme.colors.textSecondary};
  cursor: pointer;
  border-radius: ${({ theme }) => theme.radii.sm};

  ${({ theme }) => theme.media.tabletDown} {
    width: 44px;
    height: 44px;
    right: 0;
  }

  &:hover {
    color: ${({ theme }) => theme.colors.textPrimary};
    background-color: ${({ theme }) => theme.colors.surfaceElevated};
  }
`;

export const AuthBanner = styled.div<{ $variant: 'error' | 'info' | 'success' }>`
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 12px 14px;
  border-radius: ${({ theme }) => theme.radii.md};
  font-size: 0.875rem;
  line-height: 1.4;
  background-color: ${({ theme, $variant }) => {
    if ($variant === 'error') return theme.colors.expenseSoft;
    if ($variant === 'success') return theme.colors.incomeSoft;
    return theme.colors.surfaceElevated;
  }};
  color: ${({ theme, $variant }) => {
    if ($variant === 'error') return theme.colors.expense;
    if ($variant === 'success') return theme.colors.income;
    return theme.colors.textSecondary;
  }};
  border: 1px solid
    ${({ theme, $variant }) => {
      if ($variant === 'error') return theme.colors.expense;
      if ($variant === 'success') return theme.colors.income;
      return theme.colors.border;
    }};
`;

export const AuthFooter = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  padding-top: ${({ theme }) => theme.spacing.sm};
  border-top: 1px solid ${({ theme }) => theme.colors.border};
  font-size: 0.875rem;
  color: ${({ theme }) => theme.colors.textSecondary};
  text-align: center;
  flex-wrap: wrap;

  a {
    color: ${({ theme }) => theme.colors.primary};
    font-weight: 600;
    text-decoration: none;
    display: inline-flex;
    align-items: center;
    padding: 8px 6px;

    &:hover {
      text-decoration: underline;
    }
  }
`;
