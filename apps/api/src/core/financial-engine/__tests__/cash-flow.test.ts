import { describe, it, expect } from 'vitest';
import { calculateAvailableCash, calculateMonthlySummary } from '../cash-flow.js';

describe('Financial Engine - Cash Flow', () => {
  it('calcula saldo disponível somando receitas/resgates e subtraindo despesas pagas/aportes', () => {
    const result = calculateAvailableCash(
      [{ amount_cents: 500000 }, { amount_cents: 150000 }],
      [{ amount_cents: 120000 }, { amount_cents: 80000 }],
      [{ amount_cents: 100000 }],
      [{ amount_cents: 25000 }],
    );

    expect(result).toEqual({
      total_incomes_cents: 650000,
      total_expenses_paid_cents: 200000,
      total_deposits_cents: 100000,
      total_withdrawals_cents: 25000,
      available_cash_cents: 375000,
    });
  });

  it('lida com listas vazias retornando zero', () => {
    const result = calculateAvailableCash([], []);
    expect(result.available_cash_cents).toBe(0);
  });

  it('calcula resumo mensal segregando despesas pagas e pendentes (RN-005)', () => {
    const summary = calculateMonthlySummary(
      [
        { amount_cents: 500000, received_date: '2026-03-05' },
        { amount_cents: 200000, received_date: '2026-02-20' },
      ],
      [
        { amount_cents: 120000, expense_date: '2026-03-10', payment_status: 'paid' },
        { amount_cents: 80000, expense_date: '2026-03-15', payment_status: 'pending' },
        { amount_cents: 50000, expense_date: '2026-02-15', payment_status: 'paid' },
      ],
      { year: 2026, month: 3 },
    );

    expect(summary).toEqual({
      period: { year: 2026, month: 3 },
      total_incomes_cents: 500000,
      total_expenses_paid_cents: 120000,
      total_expenses_pending_cents: 80000,
      monthly_balance_cents: 380000,
    });
  });
});
