import { Decimal } from 'decimal.js';
import { DomainError } from '../errors/domain-error.js';
import { calculatePositionAndAveragePrice } from './average-price.js';
import type {
  DividendCalculationInput,
  InvestmentTransactionInput,
  MonthlyPassiveIncomeItem,
  PassiveIncomeAggregationResult,
} from './types.js';

function addDaysIso(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Calcula o valor total do provento em centavos inteiros utilizando `decimal.js`,
 * multiplicando o valor por cota/ação pela quantidade elegível na data-com.
 */
export function calculateDividendTotal(
  amountPerUnitCents: number,
  quantityReference: number,
): number {
  if (
    !Number.isFinite(amountPerUnitCents) ||
    !Number.isFinite(quantityReference) ||
    amountPerUnitCents <= 0 ||
    quantityReference <= 0
  ) {
    throw new DomainError(
      'INVALID_DIVIDEND',
      'Valor por cota e quantidade elegível devem ser maiores que zero.',
    );
  }

  const total = new Decimal(amountPerUnitCents)
    .times(new Decimal(quantityReference))
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);

  if (total.lte(0)) {
    throw new DomainError(
      'INVALID_DIVIDEND',
      'O valor total calculado do provento deve ser de pelo menos 1 centavo.',
    );
  }

  return total.toNumber();
}

/**
 * Calcula a quantidade elegível em custódia na data-com (`transaction_date <= targetComDate`).
 */
export function calculateEligiblePositionOnDate(
  transactions: readonly InvestmentTransactionInput[],
  targetComDate: string,
): number {
  const eligibleTransactions = transactions.filter(
    (tx) => tx.transaction_date <= targetComDate,
  );

  if (eligibleTransactions.length === 0) {
    return 0;
  }

  return calculatePositionAndAveragePrice(eligibleTransactions).quantity;
}

/**
 * Agrega métricas de renda passiva de forma determinística (RN-011, RN-012, RN-019):
 * - Apenas proventos com status `paid` compõem o total recebido e a média mensal.
 * - Proventos `announced` ou `pending` compõem exclusivamente os valores previstos (30/60 dias e total previsto).
 * - Proventos `cancelled` são ignorados.
 */
export function aggregatePassiveIncome(
  dividends: readonly DividendCalculationInput[],
  year: number,
  referenceDate: string = new Date().toISOString().slice(0, 10),
): PassiveIncomeAggregationResult {
  const yearPrefix = `${year}-`;
  const refYear = Number(referenceDate.slice(0, 4));
  const refMonth = Number(referenceDate.slice(5, 7));

  const targetMonthPrefix =
    refYear === year
      ? `${year}-${String(refMonth).padStart(2, '0')}`
      : `${year}-12`;

  const date30Days = addDaysIso(referenceDate, 30);
  const date60Days = addDaysIso(referenceDate, 60);

  let totalReceivedYear = new Decimal(0);
  let totalReceivedMonth = new Decimal(0);
  let projected30Days = new Decimal(0);
  let projected60Days = new Decimal(0);
  let totalProjected = new Decimal(0);

  const monthlyReceived = Array.from({ length: 12 }, () => new Decimal(0));
  const monthlyProjected = Array.from({ length: 12 }, () => new Decimal(0));

  for (const div of dividends) {
    if (div.payment_status === 'cancelled') {
      continue;
    }

    const amount = new Decimal(div.total_amount_cents);
    const isPaid = div.payment_status === 'paid';
    const isUpcoming = div.payment_status === 'announced' || div.payment_status === 'pending';

    if (div.payment_date.startsWith(yearPrefix)) {
      const monthIndex = Number(div.payment_date.slice(5, 7)) - 1;
      if (monthIndex >= 0 && monthIndex < 12) {
        if (isPaid) {
          monthlyReceived[monthIndex] = monthlyReceived[monthIndex]!.plus(amount);
          totalReceivedYear = totalReceivedYear.plus(amount);
        } else if (isUpcoming) {
          monthlyProjected[monthIndex] = monthlyProjected[monthIndex]!.plus(amount);
        }
      }
    }

    if (isPaid && div.payment_date.startsWith(targetMonthPrefix)) {
      totalReceivedMonth = totalReceivedMonth.plus(amount);
    }

    if (isUpcoming) {
      totalProjected = totalProjected.plus(amount);

      if (div.payment_date >= referenceDate && div.payment_date <= date30Days) {
        projected30Days = projected30Days.plus(amount);
      }
      if (div.payment_date >= referenceDate && div.payment_date <= date60Days) {
        projected60Days = projected60Days.plus(amount);
      }
    }
  }

  let elapsedMonths = 12;
  if (year === refYear) {
    elapsedMonths = Math.max(1, refMonth);
  } else if (year > refYear) {
    elapsedMonths = 1;
  }

  const monthlyAverage = totalReceivedYear
    .dividedBy(elapsedMonths)
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP);

  const monthlyBreakdown: MonthlyPassiveIncomeItem[] = monthlyReceived.map((rec, idx) => ({
    month: idx + 1,
    received_cents: rec.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    projected_cents: monthlyProjected[idx]!.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
  }));

  return {
    year,
    total_received_year_cents: totalReceivedYear.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    total_received_month_cents: totalReceivedMonth.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    monthly_average_cents: monthlyAverage.toNumber(),
    projected_30_days_cents: projected30Days.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    projected_60_days_cents: projected60Days.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    total_projected_cents: totalProjected.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    monthly_breakdown: monthlyBreakdown,
  };
}
