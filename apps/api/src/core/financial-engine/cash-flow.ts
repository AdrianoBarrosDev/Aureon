import { Decimal } from 'decimal.js';
import type {
  AvailableCashResult,
  CashFlowAmountItem,
  ExpenseCalculationInput,
  IncomeCalculationInput,
  MonthlySummaryPeriod,
  MonthlySummaryResult,
} from './types.js';

function sumCents(items: readonly CashFlowAmountItem[]): Decimal {
  return items.reduce((acc, item) => acc.plus(new Decimal(item.amount_cents)), new Decimal(0));
}

function isInPeriod(isoDate: string, period: MonthlySummaryPeriod): boolean {
  const [yearStr, monthStr] = isoDate.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  return year === period.year && month === period.month;
}

/**
 * Calcula o saldo disponível em caixa de forma determinística com Decimal.
 *
 * Regras aplicadas:
 * - RN-004: Recebimentos (`incomes`) e resgates (`withdrawals`) somam ao saldo.
 * - RN-005: Apenas despesas efetivamente pagas (`expensesPaid`) reduzem o saldo atual.
 * - RN-019: Aportes em investimentos (`deposits`) reduzem o caixa disponível sem duplicar despesa.
 */
export function calculateAvailableCash(
  incomes: readonly CashFlowAmountItem[],
  expensesPaid: readonly CashFlowAmountItem[],
  deposits: readonly CashFlowAmountItem[] = [],
  withdrawals: readonly CashFlowAmountItem[] = [],
): AvailableCashResult {
  const totalIncomes = sumCents(incomes);
  const totalExpensesPaid = sumCents(expensesPaid);
  const totalDeposits = sumCents(deposits);
  const totalWithdrawals = sumCents(withdrawals);

  const availableCash = totalIncomes
    .plus(totalWithdrawals)
    .minus(totalExpensesPaid)
    .minus(totalDeposits);

  return {
    total_incomes_cents: totalIncomes.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    total_expenses_paid_cents: totalExpensesPaid
      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
      .toNumber(),
    total_deposits_cents: totalDeposits.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    total_withdrawals_cents: totalWithdrawals.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    available_cash_cents: availableCash.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
  };
}

/**
 * Calcula o resumo financeiro de um mês específico (`year`, `month` 1-12).
 *
 * - Segrega despesas pagas (`paid`) das pendentes (`pending`).
 * - Saldo do mês (`monthly_balance_cents`) = receitas recebidas - despesas pagas (RN-005).
 */
export function calculateMonthlySummary(
  incomes: readonly IncomeCalculationInput[],
  expenses: readonly ExpenseCalculationInput[],
  period: MonthlySummaryPeriod,
  maxDate?: string,
): MonthlySummaryResult {
  const periodIncomes = incomes.filter(
    (inc) => isInPeriod(inc.received_date, period) && (!maxDate || inc.received_date <= maxDate),
  );
  const periodExpenses = expenses.filter((exp) => isInPeriod(exp.expense_date, period));

  const paidExpenses = periodExpenses.filter((exp) => exp.payment_status === 'paid');
  const pendingExpenses = periodExpenses.filter((exp) => exp.payment_status === 'pending');

  const totalIncomes = sumCents(periodIncomes);
  const totalPaid = sumCents(paidExpenses);
  const totalPending = sumCents(pendingExpenses);
  const monthlyBalance = totalIncomes.minus(totalPaid);

  return {
    period,
    total_incomes_cents: totalIncomes.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    total_expenses_paid_cents: totalPaid.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    total_expenses_pending_cents: totalPending.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    monthly_balance_cents: monthlyBalance.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
  };
}
