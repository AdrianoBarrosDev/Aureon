function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function addMonthsToYearMonth(yearMonth: string, offset: number): string {
  const [yStr, mStr] = yearMonth.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const dt = new Date(Date.UTC(y, m - 1 + offset, 1));
  return `${dt.getUTCFullYear()}-${pad2(dt.getUTCMonth() + 1)}`;
}

export function clampDayInMonth(year: number, month: number, day: number): string {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const safeDay = Math.min(Math.max(1, day), lastDay);
  return `${year}-${pad2(month)}-${pad2(safeDay)}`;
}

export function computeInvoiceDates(
  competenceMonth: string,
  closingDay: number,
  dueDay: number,
): { closing_date: string; due_date: string } {
  const [yStr, mStr] = competenceMonth.split('-');
  const year = Number(yStr);
  const month = Number(mStr);

  const closingDate = clampDayInMonth(year, month, closingDay);

  if (dueDay <= closingDay) {
    const nextMonth = addMonthsToYearMonth(competenceMonth, 1);
    const [nyStr, nmStr] = nextMonth.split('-');
    return {
      closing_date: closingDate,
      due_date: clampDayInMonth(Number(nyStr), Number(nmStr), dueDay),
    };
  }

  return {
    closing_date: closingDate,
    due_date: clampDayInMonth(year, month, dueDay),
  };
}

export function resolveInvoiceMonthForExpense(expenseDate: string, closingDay: number): string {
  const year = Number(expenseDate.slice(0, 4));
  const month = Number(expenseDate.slice(5, 7));
  const day = Number(expenseDate.slice(8, 10));
  const baseMonth = `${year}-${pad2(month)}`;
  return day >= closingDay ? addMonthsToYearMonth(baseMonth, 1) : baseMonth;
}

export interface FreeCashInvoiceWindow {
  currentInvoiceMonth: string;
  currentDueDate: string;
  nextInvoiceMonth: string;
  includeNextInvoice: boolean;
  eligibleMonths: string[];
}

/**
 * Determina quais meses de fatura devem ser descontados no indicador "Livre após faturas":
 * - Sempre considera a fatura cujo vencimento (due_date) cai no mês calendário atual (se ainda houver itens pendentes).
 * - Inclui a fatura do mês seguinte somente após o vencimento da fatura atual (`referenceDate > currentDueDate`).
 */
export function resolveInvoiceMonthsForFreeCash(
  referenceDate: string,
  closingDay: number,
  dueDay: number,
  storedCurrentDueDate?: string | null,
): FreeCashInvoiceWindow {
  const calendarMonth = referenceDate.slice(0, 7);
  const currentInvoiceMonth =
    dueDay <= closingDay ? addMonthsToYearMonth(calendarMonth, -1) : calendarMonth;
  const computed = computeInvoiceDates(currentInvoiceMonth, closingDay, dueDay);
  const currentDueDate = storedCurrentDueDate ?? computed.due_date;
  const nextInvoiceMonth = addMonthsToYearMonth(currentInvoiceMonth, 1);
  const includeNextInvoice = referenceDate > currentDueDate;
  const eligibleMonths = includeNextInvoice
    ? [currentInvoiceMonth, nextInvoiceMonth]
    : [currentInvoiceMonth];

  return {
    currentInvoiceMonth,
    currentDueDate,
    nextInvoiceMonth,
    includeNextInvoice,
    eligibleMonths,
  };
}
