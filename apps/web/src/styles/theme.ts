export const theme = {
  colors: {
    background: '#0B1120',
    surface: '#111827',
    surfaceElevated: '#1E293B',
    border: '#273449',
    textPrimary: '#F8FAFC',
    textSecondary: '#94A3B8',
    textMuted: '#64748B',
    primary: '#3B82F6',
    primaryHover: '#2563EB',
    income: '#10B981',
    incomeSoft: 'rgba(16, 185, 129, 0.14)',
    expense: '#EF4444',
    expenseSoft: 'rgba(239, 68, 68, 0.14)',
    warning: '#F59E0B',
    warningSoft: 'rgba(245, 158, 11, 0.14)',
    info: '#06B6D4',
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
    sm: '6px',
    md: '10px',
    lg: '14px',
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
