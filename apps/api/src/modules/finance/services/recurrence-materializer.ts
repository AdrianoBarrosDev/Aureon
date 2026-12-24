import { Prisma } from '@prisma/client';
import { prisma, runTransaction, type DbClient } from '../../../database/prisma.js';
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

function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}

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

  constructor(private readonly db: DbClient = prisma) {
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
  async settleDueRecurrences(
    userId: string,
    referenceDate: string = new Date().toISOString().slice(0, 10),
  ): Promise<void> {
    const dueIncomes = await this.incomeRepo.findDueWithoutCash(userId, referenceDate, this.db);
    if (dueIncomes.length === 0) return;

    await runTransaction(async (tx) => {
      for (const inc of dueIncomes) {
        const existingCash = await this.cashTransactionRepo.findByReference(
          userId,
          'income',
          inc.id,
          tx,
        );

        if (!existingCash) {
          await this.cashTransactionRepo.create(
            userId,
            {
              transaction_type: 'inflow',
              amount_cents: inc.amount_cents,
              transaction_date: inc.received_date,
              description: inc.description,
              reference_type: 'income',
              reference_id: inc.id,
            },
            tx,
          );
        }
      }
    });
  }

  async ensureForMonth(
    userId: string,
    year: number,
    month: number,
    referenceDate: string = new Date().toISOString().slice(0, 10),
  ): Promise<void> {
    await this.settleDueRecurrences(userId, referenceDate);

    const monthPadded = String(month).padStart(2, '0');
    const occurrenceMonth = `${year}-${monthPadded}`;
    const startOfMonth = `${occurrenceMonth}-01`;
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const endOfMonth = `${occurrenceMonth}-${String(lastDay).padStart(2, '0')}`;

    const activeRules = await this.recurringRuleRepo.findActiveUpToDate(
      userId,
      endOfMonth,
      startOfMonth,
      this.db,
    );
    if (activeRules.length === 0) return;

    const [excludedRuleIds, existingIncomesByRule, existingExpensesByRule] = await Promise.all([
      this.recurringRuleRepo.findExcludedRuleIdsForMonth(userId, occurrenceMonth, this.db),
      this.incomeRepo.findByMonthWithRule(userId, occurrenceMonth, this.db),
      this.expenseRepo.findByMonthWithRule(userId, occurrenceMonth, this.db),
    ]);

    try {
      await runTransaction(async (tx) => {
        for (const rule of activeRules) {
          if (excludedRuleIds.has(rule.id)) continue;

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
            const created = await this.incomeRepo.create(
              userId,
              {
                category_id: rule.category_id,
                description: rule.description,
                amount_cents: rule.amount_cents,
                received_date: occurrenceDate,
                recurrence: rule.frequency,
                recurrence_rule_id: rule.id,
                occurrence_month: occurrenceMonth,
                credit_card_id: rule.credit_card_id ?? null,
                notes: rule.notes,
              },
              tx,
            );
            if (isDueOrPast && !rule.credit_card_id) {
              await this.cashTransactionRepo.create(
                userId,
                {
                  transaction_type: 'inflow',
                  amount_cents: created.amount_cents,
                  transaction_date: created.received_date,
                  description: created.description,
                  reference_type: 'income',
                  reference_id: created.id,
                },
                tx,
              );
            }
            continue;
          }

          if (existingExpensesByRule.has(rule.id)) continue;

          if (rule.credit_card_id) {
            const card = await this.creditCardRepo.findById(rule.credit_card_id, userId, tx);
            if (!card) continue;

            const isVrCard = card.brand === 'vr';
            const invoiceMonth = isVrCard
              ? occurrenceMonth
              : resolveInvoiceMonthForExpense(occurrenceDate, card.closing_day ?? 25);
            const dueDate = isVrCard
              ? null
              : computeInvoiceDates(invoiceMonth, card.closing_day ?? 25, card.due_day ?? 5)
                  .due_date;
            const storedInvoice = isVrCard
              ? null
              : await this.invoiceRepo.findByCardAndMonth(card.id, invoiceMonth, userId, tx);

            const paymentStatus = isVrCard
              ? isDueOrPast
                ? 'paid'
                : 'pending'
              : storedInvoice?.status === 'paid'
                ? 'paid'
                : 'pending';

            await this.expenseRepo.create(
              userId,
              {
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
              },
              tx,
            );
            continue;
          }

          const created = await this.expenseRepo.create(
            userId,
            {
              category_id: rule.category_id,
              description: rule.description,
              amount_cents: rule.amount_cents,
              expense_date: occurrenceDate,
              payment_status: isDueOrPast ? 'paid' : 'pending',
              recurrence: rule.frequency,
              recurrence_rule_id: rule.id,
              occurrence_month: occurrenceMonth,
              notes: rule.notes,
            },
            tx,
          );
          if (isDueOrPast) {
            await this.cashTransactionRepo.create(
              userId,
              {
                transaction_type: 'outflow',
                amount_cents: created.amount_cents,
                transaction_date: created.expense_date,
                description: created.description,
                reference_type: 'expense',
                reference_id: created.id,
              },
              tx,
            );
          }
        }
      });
    } catch (error) {
      // Ignore race-condition duplicates if concurrent requests materialize the same month
      if (!isUniqueConstraintError(error)) {
        throw error;
      }
    }
  }

  async ensureForRange(
    userId: string,
    startDate?: string,
    endDate?: string,
    referenceDate: string = new Date().toISOString().slice(0, 10),
  ): Promise<void> {
    if (!startDate && !endDate) {
      const now = new Date();
      await this.ensureForMonth(userId, now.getUTCFullYear(), now.getUTCMonth() + 1, referenceDate);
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
      await this.ensureForMonth(userId, curYear, curMonth, referenceDate);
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
  async ensureForInvoiceMonth(
    userId: string,
    competenceMonth: string,
    referenceDate: string = new Date().toISOString().slice(0, 10),
  ): Promise<void> {
    const prevMonth = addMonthsToYearMonth(competenceMonth, -1);
    const [py, pm] = prevMonth.split('-').map(Number);
    const [cy, cm] = competenceMonth.split('-').map(Number);
    if (py && pm) {
      await this.ensureForMonth(userId, py, pm, referenceDate);
    }
    if (cy && cm) {
      await this.ensureForMonth(userId, cy, cm, referenceDate);
    }
  }
}
