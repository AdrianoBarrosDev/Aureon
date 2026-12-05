/**
 * Aureon - Shared Utility Functions
 */

import type { CurrencyCode } from '../types/index.js';

/**
 * Formats a numeric or string value as a currency string.
 */
export function formatCurrency(
  value: number | string,
  currency: CurrencyCode = 'BRL',
  locale: string = 'pt-BR',
): string {
  const numericValue = typeof value === 'string' ? parseFloat(value) : value;
  if (Number.isNaN(numericValue)) {
    return 'R$ 0,00';
  }

  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(numericValue);
}

/**
 * Formats an ISO date string or Date object into localized format (DD/MM/YYYY).
 */
export function formatDate(date: Date | string, locale: string = 'pt-BR'): string {
  const parsed = typeof date === 'string' ? new Date(date) : date;
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }

  return new Intl.DateTimeFormat(locale, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(parsed);
}

/**
 * Validates whether a value is a non-empty string.
 */
export function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/**
 * Restricts a value to a specified interval [min, max].
 */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
