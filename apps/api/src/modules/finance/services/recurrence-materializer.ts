import type { DatabaseSync } from 'node:sqlite';
import { getDatabase, runTransaction } from '../../../database/connection.js';
import { CreditCardRepository } from '../../credit-cards/repositories/credit-card.repository.js';
import { InvoiceRepository } from '../../credit-cards/repositories/invoice.repository.js';
import {
  addMonthsToYearMonth,
  clampDayInMonth,
  computeInvoiceDates,
  resolveInvoiceMonthForExpense,
} from '../../credit-cards/utils/invoice-dates.js';
import { CashTransactionRepository } from '../repositories/cash-transaction.repository.js';
import { ExpenseRepository } from '../repositories/expense.repository.js';
import { IncomeRepository } from '../repositories/income.repository.js';
import { RecurringRuleRepository } from '../repositories/recurring-rule.repository.js';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const YEAR_MONTH_RE = /^\d{4}-\d{2}$/;

/**
 * Materializa sob demanda (lazy) apenas as ocorrências do mês solicitado
 * para regras de recorrência ativas (receitas, despesas em conta, despesas no cartão e recargas VR).
 * Também garante que lançamentos recorrentes futuros só entrem no caixa quando
 * `referenceDate >= data do pagamento`.
 */
export class RecurrenceMaterializer {
  private readonly recurringRuleRepo: RecurringRuleRepository;
  private readonly incomeRepo: IncomeRepository;
  private readonly expenseRepo: ExpenseRepository;
  private readonly cashTransactionRepo: CashTransactionRepository;
  private readonly creditCardRepo: CreditCardRepository;
  private readonly invoiceRepo: InvoiceRepository;

  constructor(private readonly db: DatabaseSync = getDatabase()) {
    this.recurringRuleRepo = new RecurringRuleRepository(db);
    this.incomeRepo = new IncomeRepository(db);
    this.expenseRepo = new ExpenseRepository(db);
    this.cashTransactionRepo = new CashTransactionRepository(db);
    this.creditCardRepo = new CreditCardRepository(db);
    this.invoiceRepo = new InvoiceRepository(db);
  }

  /**
   * Registra em `cash_transactions` receitas recorrentes cuja data de recebimento venceu (`<= referenceDate`).
   */
  settleDueRecurrences(userId: string, referenceDate?: string): void;
  /** @deprecated Legacy overload until CreditCardService migrates to userId in Task 4 */
  settleDueRecurrences(referenceDate?: string): void;
  settleDueRecurrences(arg1?: string, arg2?: string): void {
    const today = new Date().toISOString().slice(0, 10);
    const hasUserId =
      arg2 !== undefined || (typeof arg1 === 'string' && !ISO_DATE_RE.test(arg1));
    const userId = hasUserId ? arg1 : undefined;
    const referenceDate = (hasUserId ? arg2 : arg1) ?? today;

    const dueIncomes = userId
      ? this.incomeRepo.findDueWithoutCash(userId, referenceDate)
      : this.incomeRepo.findDueWithoutCash(referenceDate);

    if (dueIncomes.length === 0) return;

    runTransaction(() => {
      for (const inc of dueIncomes) {
        const effectiveUserId = userId ?? inc.user_id ?? undefined;
        const existingCash = effectiveUserId
          ? this.cashTransactionRepo.findByReference(effectiveUserId, 'income', inc.id)
          : this.cashTransactionRepo.findByReference('income', inc.id);

        if (!existingCash) {
          const payload = {
            transaction_type: 'inflow' as const,
            amount_cents: inc.amount_cents,
            transaction_date: inc.received_date,
            description: inc.description,
            reference_type: 'income' as const,
            reference_id: inc.id,
          };
          if (effectiveUserId) {
            this.cashTransactionRepo.create(effectiveUserId, payload);
          } else {
            this.cashTransactionRepo.create(payload);
          }
        }
      }
    }, this.db);
  }

  ensureForMonth(userId: string, year: number, month: number, referenceDate?: string): void;
  /** @deprecated Legacy overload until CreditCardService migrates to userId in Task 4 */
  ensureForMonth(year: number, month: number, referenceDate?: string): void;
  ensureForMonth(
    arg1: string | number,
    arg2: number,
    arg3?: string | number,
    arg4?: string,
  ): void {
    const today = new Date().toISOString().slice(0, 10);
    const hasUserId = typeof arg1 === 'string';
    const userId = hasUserId ? arg1 : undefined;
    const year = hasUserId ? arg2 : arg1;
    const month = hasUserId ? (arg3 as number) : arg2;
    const referenceDate = (hasUserId ? arg4 : (arg3 as string | undefined)) ?? today;

    if (userId) {
      this.settleDueRecurrences(userId, referenceDate);
    } else {
      this.settleDueRecurrences(referenceDate);
    }

    const monthPadded = String(month).padStart(2, '0');
    const occurrenceMonth = `${year}-${monthPadded}`;
    const startOfMonth = `${occurrenceMonth}-01`;
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const endOfMonth = `${occurrenceMonth}-${String(lastDay).padStart(2, '0')}`;

    const activeRules = userId
      ? this.recurringRuleRepo.findActiveUpToDate(userId, endOfMonth, startOfMonth)
      : this.recurringRuleRepo.findActiveUpToDate(endOfMonth, startOfMonth);
    if (activeRules.length === 0) return;

    const excludedRuleIds = userId
      ? this.recurringRuleRepo.findExcludedRuleIdsForMonth(userId, occurrenceMonth)
      : this.recurringRuleRepo.findExcludedRuleIdsForMonth(occurrenceMonth);
    const existingIncomesByRule = userId
      ? this.incomeRepo.findByMonthWithRule(userId, occurrenceMonth)
      : this.incomeRepo.findByMonthWithRule(occurrenceMonth);
    const existingExpensesByRule = userId
      ? this.expenseRepo.findByMonthWithRule(userId, occurrenceMonth)
      : this.expenseRepo.findByMonthWithRule(occurrenceMonth);

    runTransaction(() => {
      for (const rule of activeRules) {
        if (excludedRuleIds.has(rule.id)) continue;

        const ruleUserId = userId ?? rule.user_id ?? '';
        const ruleStartMonth = rule.start_date.slice(0, 7);
        if (occurrenceMonth < ruleStartMonth) continue;

        if (rule.frequency === 'yearly') {
          const ruleMonth = Number(rule.start_date.slice(5, 7));
          if (ruleMonth !== month) continue;
        }

        const occurrenceDate = clampDayInMonth(year, month, rule.day_of_month);
        if (occurrenceDate < rule.start_date) continue;
        if (rule.end_date && occurrenceDate > rule.end_date) continue;

        const isDueOrPast = occurrenceDate <= referenceDate;

        if (rule.kind === 'income') {
          if (existingIncomesByRule.has(rule.id)) continue;
          const created = this.incomeRepo.create(ruleUserId, {
            category_id: rule.category_id,
            description: rule.description,
            amount_cents: rule.amount_cents,
            received_date: occurrenceDate,
            recurrence: rule.frequency,
            recurrence_rule_id: rule.id,
            occurrence_month: occurrenceMonth,
            credit_card_id: rule.credit_card_id ?? null,
            notes: rule.notes,
          });
          if (isDueOrPast && !rule.credit_card_id) {
            this.cashTransactionRepo.create(ruleUserId, {
              transaction_type: 'inflow',
              amount_cents: created.amount_cents,
              transaction_date: created.received_date,
              description: created.description,
              reference_type: 'income',
              reference_id: created.id,
            });
          }
          continue;
        }

        if (existingExpensesByRule.has(rule.id)) continue;

        if (rule.credit_card_id) {
          const card = this.creditCardRepo.findById(rule.credit_card_id, userId);
          if (!card) continue;

          const isVrCard = card.brand === 'vr';
          const invoiceMonth = isVrCard
            ? occurrenceMonth
            : resolveInvoiceMonthForExpense(occurrenceDate, card.closing_day ?? 25);
          const dueDate = isVrCard
            ? null
            : computeInvoiceDates(invoiceMonth, card.closing_day ?? 25, card.due_day ?? 5).due_date;
          const storedInvoice = isVrCard
            ? null
            : this.invoiceRepo.findByCardAndMonth(card.id, invoiceMonth, userId);

          const paymentStatus = isVrCard
            ? isDueOrPast
              ? 'paid'
              : 'pending'
            : storedInvoice?.status === 'paid'
              ? 'paid'
              : 'pending';

          this.expenseRepo.create(ruleUserId, {
            category_id: rule.category_id,
            description: rule.description,
            amount_cents: rule.amount_cents,
            expense_date: occurrenceDate,
            due_date: dueDate,
            payment_status: paymentStatus,
            recurrence: rule.frequency,
            recurrence_rule_id: rule.id,
            occurrence_month: occurrenceMonth,
            notes: rule.notes,
            credit_card_id: card.id,
            invoice_month: invoiceMonth,
          });
          continue;
        }

        const created = this.expenseRepo.create(ruleUserId, {
          category_id: rule.category_id,
          description: rule.description,
          amount_cents: rule.amount_cents,
          expense_date: occurrenceDate,
          payment_status: isDueOrPast ? 'paid' : 'pending',
          recurrence: rule.frequency,
          recurrence_rule_id: rule.id,
          occurrence_month: occurrenceMonth,
          notes: rule.notes,
        });
        if (isDueOrPast) {
          this.cashTransactionRepo.create(ruleUserId, {
            transaction_type: 'outflow',
            amount_cents: created.amount_cents,
            transaction_date: created.expense_date,
            description: created.description,
            reference_type: 'expense',
            reference_id: created.id,
          });
        }
      }
    }, this.db);
  }

  ensureForRange(userId: string, startDate?: string, endDate?: string, referenceDate?: string): void;
  /** @deprecated Legacy overload until CreditCardService migrates to userId in Task 4 */
  ensureForRange(startDate?: string, endDate?: string, referenceDate?: string): void;
  ensureForRange(arg1?: string, arg2?: string, arg3?: string, arg4?: string): void {
    const today = new Date().toISOString().slice(0, 10);
    const hasUserId = typeof arg1 === 'string' && !ISO_DATE_RE.test(arg1);
    const userId = hasUserId ? arg1 : undefined;
    const startDate = hasUserId ? arg2 : arg1;
    const endDate = hasUserId ? arg3 : arg2;
    const referenceDate = (hasUserId ? arg4 : arg3) ?? today;

    if (!startDate && !endDate) {
      const now = new Date();
      if (userId) {
        this.ensureForMonth(userId, now.getUTCFullYear(), now.getUTCMonth() + 1, referenceDate);
      } else {
        this.ensureForMonth(now.getUTCFullYear(), now.getUTCMonth() + 1, referenceDate);
      }
      return;
    }
    const start = startDate ?? endDate!;
    const end = endDate ?? startDate!;
    let curYear = Number(start.slice(0, 4));
    let curMonth = Number(start.slice(5, 7));
    const endYear = Number(end.slice(0, 4));
    const endMonth = Number(end.slice(5, 7));

    let guard = 0;
    while ((curYear < endYear || (curYear === endYear && curMonth <= endMonth)) && guard < 24) {
      if (userId) {
        this.ensureForMonth(userId, curYear, curMonth, referenceDate);
      } else {
        this.ensureForMonth(curYear, curMonth, referenceDate);
      }
      curMonth += 1;
      if (curMonth > 12) {
        curMonth = 1;
        curYear += 1;
      }
      guard += 1;
    }
  }

  /**
   * Para faturas de cartão de crédito, compras entre o fechamento do mês anterior
   * e o fechamento do mês de competência entram na fatura de `competenceMonth`.
   * Garantimos ambos os meses calendário (competenceMonth - 1 e competenceMonth).
   */
  ensureForInvoiceMonth(userId: string, competenceMonth: string, referenceDate?: string): void;
  /** @deprecated Legacy overload until CreditCardService migrates to userId in Task 4 */
  ensureForInvoiceMonth(competenceMonth: string, referenceDate?: string): void;
  ensureForInvoiceMonth(arg1: string, arg2?: string, arg3?: string): void {
    const today = new Date().toISOString().slice(0, 10);
    const hasUserId = !YEAR_MONTH_RE.test(arg1);
    const userId = hasUserId ? arg1 : undefined;
    const competenceMonth = hasUserId ? arg2! : arg1;
    const referenceDate = (hasUserId ? arg3 : arg2) ?? today;

    const prevMonth = addMonthsToYearMonth(competenceMonth, -1);
    const [py, pm] = prevMonth.split('-').map(Number);
    const [cy, cm] = competenceMonth.split('-').map(Number);
    if (py && pm) {
      if (userId) {
        this.ensureForMonth(userId, py, pm, referenceDate);
      } else {
        this.ensureForMonth(py, pm, referenceDate);
      }
    }
    if (cy && cm) {
      if (userId) {
        this.ensureForMonth(userId, cy, cm, referenceDate);
      } else {
        this.ensureForMonth(cy, cm, referenceDate);
      }
    }
  }
}
