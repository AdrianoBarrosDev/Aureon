import type { DividendEventType, DividendPaymentStatus } from '../types';

export const EVENT_TYPE_LABELS: Record<DividendEventType, string> = {
  dividend: 'Dividendo',
  jcp: 'JCP',
  fii_yield: 'Rendimento FII',
  amortization: 'Amortização',
  other: 'Outro',
};

export const PAYMENT_STATUS_LABELS: Record<DividendPaymentStatus, string> = {
  announced: 'Anunciado',
  pending: 'Pendente',
  paid: 'Pago',
  cancelled: 'Cancelado',
};

export const MONTH_SHORT_LABELS = [
  'Jan',
  'Fev',
  'Mar',
  'Abr',
  'Mai',
  'Jun',
  'Jul',
  'Ago',
  'Set',
  'Out',
  'Nov',
  'Dez',
];
