import Decimal from 'decimal.js';
import { formatCurrency } from '@aureon/shared';

export function formatCentsToBRL(cents: number): string {
  const reais = new Decimal(cents).dividedBy(100).toNumber();
  return formatCurrency(reais, 'BRL', 'pt-BR');
}

export function formatIsoDateBR(isoDate: string): string {
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function formatPercentBR(value: number): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(2).replace('.', ',')}%`;
}
