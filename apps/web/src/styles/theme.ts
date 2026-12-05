export const theme = {
  colors: {
    background: '#F6F9F7',
    surface: '#FFFFFF',
    surfaceElevated: '#F0F5F2',
    sidebarBg: '#EDF4EF',
    border: '#E2EBE5',
    textPrimary: '#112A22',
    textSecondary: '#5A6E65',
    textMuted: '#8A9C94',
    primary: '#133C2E',
    primaryHover: '#1B513F',
    primarySoft: 'rgba(19, 60, 46, 0.1)',
    accent: '#B9F36B',
    accentSoft: '#E8F7D4',
    income: '#16A34A',
    incomeSoft: 'rgba(22, 163, 74, 0.12)',
    expense: '#DC2626',
    expenseSoft: 'rgba(220, 38, 38, 0.12)',
    warning: '#D97706',
    warningSoft: 'rgba(217, 119, 6, 0.14)',
    info: '#0D9488',
    onPrimary: '#FFFFFF',
  },
  breakpoints: {
    mobileMax: '767px',
    tabletMin: '768px',
    tabletMax: '1023px',
    desktopMin: '1024px',
  },
  media: {
    mobile: '@media (max-width: 767px)',
    tablet: '@media (min-width: 768px) and (max-width: 1023px)',
    desktop: '@media (min-width: 1024px)',
  },
  radii: {
    sm: '8px',
    md: '12px',
    lg: '16px',
    pill: '9999px',
  },
  shadows: {
    card: '0 2px 10px rgba(17, 42, 34, 0.03)',
  },
  spacing: {
    xs: '4px',
    sm: '8px',
    md: '16px',
    lg: '24px',
    xl: '32px',
  },
} as const;

export type AppTheme = typeof theme;
