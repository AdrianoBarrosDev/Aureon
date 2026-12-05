/**
 * Aureon - Shared Type Definitions
 */

export type CurrencyCode = 'BRL' | 'USD' | 'EUR';

export type AccountType = 'CHECKING' | 'SAVINGS' | 'INVESTMENT' | 'CASH' | 'CREDIT_CARD';

export type TransactionType = 'INCOME' | 'EXPENSE' | 'TRANSFER';

export type TransactionStatus = 'COMPLETED' | 'PENDING' | 'CANCELLED';

export type AssetType =
  'STOCK' | 'FII' | 'ETF' | 'FIXED_INCOME' | 'CRYPTO' | 'BDR' | 'TREASURY' | 'OTHER';

export type OrderType = 'BUY' | 'SELL';

export type DividendType = 'DIVIDEND' | 'JCP' | 'RENDIMENTO' | 'AMORTIZATION' | 'OTHER';

export interface AuditTimestamps {
  createdAt: string;
  updatedAt: string;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
  timestamp: string;
}

export interface ApiErrorResponse {
  success: false;
  error: string;
  message: string;
  details?: unknown;
  timestamp: string;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedResponse<T> {
  success: true;
  data: T[];
  pagination: PaginationMeta;
  timestamp: string;
}
