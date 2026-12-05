import { AppError } from './app-error.js';

const DEFAULT_MESSAGES: Record<string, string> = {
  INSUFFICIENT_POSITION: 'Quantidade insuficiente em custódia para realizar a venda.',
  INVALID_TRANSACTION: 'Operação financeira inválida.',
};

export class DomainError extends AppError {
  constructor(code: string, message?: string, statusCode: number = 422, details?: unknown) {
    super(message ?? DEFAULT_MESSAGES[code] ?? code, statusCode, code, details, true);
    this.name = 'DomainError';
    Object.setPrototypeOf(this, DomainError.prototype);
  }
}
