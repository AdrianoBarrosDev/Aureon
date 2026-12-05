import { Decimal } from 'decimal.js';
import { DomainError } from '../errors/domain-error.js';
import type { InvestmentTransactionInput, PositionCalculationResult } from './types.js';

/**
 * Ordena operações cronologicamente por `transaction_date` (ISO YYYY-MM-DD).
 * Em caso de mesma data, usa `created_at` e, por fim, compras antes de vendas para
 * evitar falso bloqueio em day-trade na mesma data, preservando a ordem original.
 */
function sortTransactionsChronologically(
  transactions: readonly InvestmentTransactionInput[],
): InvestmentTransactionInput[] {
  return transactions
    .map((tx, index) => ({ tx, index }))
    .sort((a, b) => {
      const dateCmp = a.tx.transaction_date.localeCompare(b.tx.transaction_date);
      if (dateCmp !== 0) return dateCmp;

      if (a.tx.created_at && b.tx.created_at) {
        const createdCmp = a.tx.created_at.localeCompare(b.tx.created_at);
        if (createdCmp !== 0) return createdCmp;
      }

      if (a.tx.transaction_type !== b.tx.transaction_type) {
        return a.tx.transaction_type === 'buy' ? -1 : 1;
      }

      return a.index - b.index;
    })
    .map((entry) => entry.tx);
}

/**
 * Calcula posição consolidada, preço médio ponderado e lucro/prejuízo realizado
 * de forma determinística utilizando `decimal.js`.
 *
 * Regras aplicadas:
 * - Ordenação cronológica das operações.
 * - Compra: incorpora taxas ao custo total e recalcula o preço médio ponderado.
 * - Venda: valida saldo suficiente (`DomainError('INSUFFICIENT_POSITION')` se exceder custódia),
 *   mantém o preço médio inalterado (zerando se quantidade final = 0) e apura PnL realizado.
 */
export function calculatePositionAndAveragePrice(
  transactions: readonly InvestmentTransactionInput[],
): PositionCalculationResult {
  const ordered = sortTransactionsChronologically(transactions);

  let quantity = new Decimal(0);
  let averagePrice = new Decimal(0);
  let totalCost = new Decimal(0);
  let realizedPnl = new Decimal(0);
  let totalBought = new Decimal(0);
  let totalSold = new Decimal(0);

  for (const tx of ordered) {
    const txQty = new Decimal(tx.quantity);
    const txPrice = new Decimal(tx.unit_price_cents);
    const txFees = new Decimal(tx.fees_cents ?? 0);

    if (txQty.lte(0) || txPrice.lte(0) || txFees.lt(0)) {
      throw new DomainError(
        'INVALID_TRANSACTION',
        'Quantidade e preço unitário devem ser positivos e taxas não podem ser negativas.',
      );
    }

    if (tx.transaction_type === 'buy') {
      const purchaseCost = txQty.times(txPrice).plus(txFees);
      totalCost = totalCost.plus(purchaseCost);
      quantity = quantity.plus(txQty);
      averagePrice = totalCost.dividedBy(quantity);
      totalBought = totalBought.plus(purchaseCost);
    } else {
      if (txQty.gt(quantity)) {
        throw new DomainError(
          'INSUFFICIENT_POSITION',
          `Saldo insuficiente em custódia: tentativa de vender ${txQty.toString()}, disponível ${quantity.toString()}.`,
        );
      }

      const saleProceeds = txQty.times(txPrice).minus(txFees);
      const costBasisSold = txQty.times(averagePrice);
      realizedPnl = realizedPnl.plus(saleProceeds.minus(costBasisSold));
      totalSold = totalSold.plus(saleProceeds);

      quantity = quantity.minus(txQty);

      if (quantity.isZero()) {
        averagePrice = new Decimal(0);
        totalCost = new Decimal(0);
      } else {
        totalCost = quantity.times(averagePrice);
      }
    }
  }

  return {
    quantity: quantity.toDecimalPlaces(8, Decimal.ROUND_HALF_UP).toNumber(),
    average_price_cents: averagePrice.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    total_cost_cents: totalCost.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    realized_pnl_cents: realizedPnl.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    total_bought_cents: totalBought.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    total_sold_cents: totalSold.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
  };
}
