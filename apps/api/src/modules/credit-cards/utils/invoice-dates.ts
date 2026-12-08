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
