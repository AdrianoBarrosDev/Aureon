import { Decimal } from 'decimal.js';

function getEasterSundayUtc(year: number): Date {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(year, month - 1, day));
}

function addDaysUtc(date: Date, days: number): string {
  const copy = new Date(date.getTime());
  copy.setUTCDate(copy.getUTCDate() + days);
  return copy.toISOString().slice(0, 10);
}

const holidayCache = new Map<number, Set<string>>();

function getBrazilianNationalHolidays(year: number): Set<string> {
  const cached = holidayCache.get(year);
  if (cached) return cached;

  const fixed = [
    `${year}-01-01`, // Confraternização Universal
    `${year}-04-21`, // Tiradentes
    `${year}-05-01`, // Dia do Trabalho
    `${year}-09-07`, // Independência do Brasil
    `${year}-10-12`, // Nossa Senhora Aparecida
    `${year}-11-02`, // Finados
    `${year}-11-15`, // Proclamação da República
    `${year}-11-20`, // Consciência Negra
    `${year}-12-25`, // Natal
  ];

  const easter = getEasterSundayUtc(year);
  const movable = [
    addDaysUtc(easter, -48), // Segunda de Carnaval
    addDaysUtc(easter, -47), // Terça de Carnaval
    addDaysUtc(easter, -2), // Sexta-Feira Santa
    addDaysUtc(easter, 60), // Corpus Christi
  ];

  const set = new Set([...fixed, ...movable]);
  holidayCache.set(year, set);
  return set;
}

/**
 * Verifica se uma data YYYY-MM-DD é dia útil no calendário brasileiro
 * (exclui fins de semana e feriados nacionais fixos e móveis).
 */
export function isBrazilianBusinessDay(isoDate: string): boolean {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dayOfWeek = dt.getUTCDay();
  if (dayOfWeek === 0 || dayOfWeek === 6) return false;

  const holidays = getBrazilianNationalHolidays(y);
  return !holidays.has(isoDate);
}

/**
 * Conta os dias úteis estritamente após `startExclusiveIso` até `endInclusiveIso`.
 */
export function countBusinessDaysBetween(startExclusiveIso: string, endInclusiveIso: string): number {
  if (endInclusiveIso <= startExclusiveIso) return 0;

  const [sy, sm, sd] = startExclusiveIso.split('-').map(Number);
  const [ey, em, ed] = endInclusiveIso.split('-').map(Number);
  if (!sy || !sm || !sd || !ey || !em || !ed) return 0;

  const cursor = new Date(Date.UTC(sy, sm - 1, sd + 1));
  const endMs = Date.UTC(ey, em - 1, ed);
  let count = 0;

  while (cursor.getTime() <= endMs) {
    const iso = cursor.toISOString().slice(0, 10);
    if (isBrazilianBusinessDay(iso)) {
      count += 1;
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  return count;
}

export interface FixedIncomeValuationInput {
  principal_cents: number;
  indexer: 'cdi' | 'selic' | 'ipca' | 'prefixado';
  rate_value: number;
  application_date: string;
  maturity_date: string | null;
}

export interface FixedIncomeValuationResult {
  business_days: number;
  current_value_cents: number;
  yield_cents: number;
  yield_percent: number;
}

/**
 * Calcula o valor atualizado de um título de renda fixa com base em 252 dias úteis/ano.
 * Rendimentos são aplicados exclusivamente nos dias úteis decorridos.
 */
export function calculateFixedIncomeValuation(
  input: FixedIncomeValuationInput,
  cdiAnnualRatePercent: number,
  referenceDate: string,
): FixedIncomeValuationResult {
  const effectiveEnd =
    input.maturity_date && input.maturity_date < referenceDate
      ? input.maturity_date
      : referenceDate;

  const businessDays = countBusinessDaysBetween(input.application_date, effectiveEnd);

  if (businessDays <= 0) {
    return {
      business_days: 0,
      current_value_cents: input.principal_cents,
      yield_cents: 0,
      yield_percent: 0,
    };
  }

  let dailyRate: number;
  if (input.indexer === 'cdi' || input.indexer === 'selic') {
    const baseAnnual = cdiAnnualRatePercent / 100;
    const baseDaily = Math.pow(1 + baseAnnual, 1 / 252) - 1;
    dailyRate = baseDaily * (input.rate_value / 100);
  } else {
    const annual = input.rate_value / 100;
    dailyRate = Math.pow(1 + annual, 1 / 252) - 1;
  }

  const factor = new Decimal(1 + dailyRate).pow(businessDays);
  const currentValueCents = new Decimal(input.principal_cents)
    .times(factor)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber();
  const yieldCents = currentValueCents - input.principal_cents;
  const yieldPercent = new Decimal(yieldCents)
    .dividedBy(input.principal_cents)
    .times(100)
    .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
    .toNumber();

  return {
    business_days: businessDays,
    current_value_cents: currentValueCents,
    yield_cents: yieldCents,
    yield_percent: yieldPercent,
  };
}
