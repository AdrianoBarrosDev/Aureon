import { Decimal } from 'decimal.js';
import type {
  ConsolidatedPatrimonyResult,
  ExternalCashFlowItem,
  PatrimonyGrowthInput,
  PatrimonyGrowthResult,
} from './types.js';

/**
 * Consolida o patrimônio total somando saldo disponível em caixa e valor atual
 * da carteira de investimentos usando aritmética decimal exata (RN-019).
 *
 * Transferências entre caixa e investimentos não duplicam o patrimônio porque
 * `cashBalanceCents` já desconta `investment_deposit` e soma `investment_withdrawal`.
 */
export function consolidateTotalPatrimony(
  cashBalanceCents: number,
  portfolioValueCents: number,
): ConsolidatedPatrimonyResult {
  const cash = new Decimal(cashBalanceCents);
  const portfolio = new Decimal(portfolioValueCents);
  const total = cash.plus(portfolio);

  return {
    cash_balance_cents: cash.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    investment_value_cents: portfolio.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    total_patrimony_cents: total.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
  };
}

/**
 * Calcula o aporte líquido externo no período, desconsiderando transferências internas
 * entre caixa e investimentos (`investment_deposit`, `investment_withdrawal`) e
 * rendimentos de proventos (`dividend`), que representam retorno e não aporte novo.
 */
export function calculateNetExternalContributions(
  cashTransactions: readonly ExternalCashFlowItem[],
): number {
  let net = new Decimal(0);

  for (const tx of cashTransactions) {
    if (tx.transaction_type === 'investment_deposit' || tx.transaction_type === 'investment_withdrawal') {
      continue;
    }
    if (tx.reference_type === 'dividend') {
      continue;
    }

    const amount = new Decimal(tx.amount_cents);
    if (tx.transaction_type === 'inflow') {
      net = net.plus(amount);
    } else if (tx.transaction_type === 'outflow') {
      net = net.minus(amount);
    }
  }

  return net.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

/**
 * Segrega explicitamente o crescimento patrimonial do período entre aporte líquido
 * e ganho de capital / rentabilidade:
 * `crescimentoTotal = aporteLiquidoNoPeriodo + rentabilidadeNoPeriodo` (RN-003, RN-009, RN-010).
 */
export function calculatePatrimonyGrowthDecomposition(
  input: PatrimonyGrowthInput,
): PatrimonyGrowthResult {
  const initial = new Decimal(input.initial_patrimony_cents);
  const final = new Decimal(input.final_patrimony_cents);
  const netContributions = new Decimal(input.net_contributions_cents);

  const totalGrowth = final.minus(initial);
  const periodReturn = totalGrowth.minus(netContributions);

  const investedBase = initial.plus(netContributions);
  const returnPercent = investedBase.gt(0)
    ? periodReturn.dividedBy(investedBase).times(100)
    : initial.gt(0)
      ? periodReturn.dividedBy(initial).times(100)
      : new Decimal(0);

  return {
    initial_patrimony_cents: initial.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    final_patrimony_cents: final.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    total_growth_cents: totalGrowth.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    net_contributions_cents: netContributions.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    period_return_cents: periodReturn.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    period_return_percent: returnPercent.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
  };
}
