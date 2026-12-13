import Decimal from 'decimal.js';
import type { InvestmentTransactionType, PortfolioItem } from '../types';

export interface SimulateTransactionInput {
  position?: PortfolioItem;
  transactionType: InvestmentTransactionType;
  quantity: number;
  unitPriceCents: number;
  feesCents: number;
}

export interface TransactionSimulationResult {
  transactionType: InvestmentTransactionType;
  hasUnitPrice: boolean;
  isInvalidQuantity: boolean;
  oldQty: number;
  finalQty: number;
  oldAvgPriceCents: number;
  newAvgPriceCents: number;
  pmVariationCents: number;
  pmDirection: 'up' | 'down' | 'unchanged';
  oldTotalCostCents: number;
  investedCents: number;
  grossCents: number;
  feesCents: number;
  operationTotalCents: number;
  cashFlowCents: number;
  realizedPnlCents: number;
}

function sanitizeNonNegative(value: number): number {
  return Number.isFinite(value) && value > 0 ? value : 0;
}

/**
 * Simula o impacto de uma operação de compra ou venda na posição atual de um ativo,
 * espelhando as regras de cálculo do motor financeiro do backend (`average-price.ts`).
 */
export function simulateInvestmentTransaction({
  position,
  transactionType,
  quantity,
  unitPriceCents,
  feesCents,
}: SimulateTransactionInput): TransactionSimulationResult {
  const safeQty = new Decimal(sanitizeNonNegative(quantity));
  const safePrice = new Decimal(sanitizeNonNegative(unitPriceCents));
  const safeFees = new Decimal(sanitizeNonNegative(feesCents));

  const hasUnitPrice = safePrice.gt(0);
  const canSimulatePriceImpact = safeQty.gt(0) && hasUnitPrice;

  const oldQtyDec = new Decimal(position?.quantity ?? 0);
  const oldAvgPriceDec = new Decimal(position?.average_price_cents ?? 0);
  const oldTotalCostDec = position
    ? new Decimal(position.total_cost_cents)
    : oldQtyDec.times(oldAvgPriceDec);

  const oldQty = oldQtyDec.toDecimalPlaces(8, Decimal.ROUND_HALF_UP).toNumber();
  const oldAvgPriceCents = oldAvgPriceDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber();
  const oldTotalCostCents = oldTotalCostDec.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
  const safeFeesCents = safeFees.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();

  const isInvalidQuantity = transactionType === 'sell' && safeQty.gt(oldQtyDec);
  const finalQtyDec = isInvalidQuantity
    ? oldQtyDec
    : transactionType === 'buy'
      ? oldQtyDec.plus(safeQty)
      : oldQtyDec.minus(safeQty);
  const finalQty = finalQtyDec.toDecimalPlaces(8, Decimal.ROUND_HALF_UP).toNumber();

  // Enquanto não houver preço unitário e quantidade informados, preserva todos os valores ligados ao preço.
  if (isInvalidQuantity || !canSimulatePriceImpact) {
    return {
      transactionType,
      hasUnitPrice,
      isInvalidQuantity,
      oldQty,
      finalQty,
      oldAvgPriceCents,
      newAvgPriceCents: oldAvgPriceCents,
      pmVariationCents: 0,
      pmDirection: 'unchanged',
      oldTotalCostCents,
      investedCents: oldTotalCostCents,
      grossCents: 0,
      feesCents: safeFeesCents,
      operationTotalCents: 0,
      cashFlowCents: 0,
      realizedPnlCents: 0,
    };
  }

  const grossDec = safeQty.times(safePrice);
  const grossCents = grossDec.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();

  if (transactionType === 'buy') {
    const purchaseCostDec = grossDec.plus(safeFees);
    const investedDec = oldTotalCostDec.plus(purchaseCostDec);
    const newAvgPriceDec = finalQtyDec.gt(0) ? investedDec.dividedBy(finalQtyDec) : new Decimal(0);
    const variationDec = newAvgPriceDec.minus(oldAvgPriceDec);
    const roundedVariationCents = variationDec
      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
      .toNumber();

    return {
      transactionType,
      hasUnitPrice,
      isInvalidQuantity: false,
      oldQty,
      finalQty,
      oldAvgPriceCents,
      newAvgPriceCents: newAvgPriceDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
      pmVariationCents: roundedVariationCents,
      pmDirection:
        roundedVariationCents > 0 ? 'up' : roundedVariationCents < 0 ? 'down' : 'unchanged',
      oldTotalCostCents,
      investedCents: investedDec.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
      grossCents,
      feesCents: safeFeesCents,
      operationTotalCents: purchaseCostDec.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
      cashFlowCents: purchaseCostDec.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
      realizedPnlCents: 0,
    };
  }

  const saleProceedsDec = grossDec.minus(safeFees);
  const clampedProceedsCents = Math.max(
    0,
    saleProceedsDec.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
  );
  const costBasisSoldDec = safeQty.times(oldAvgPriceDec);
  const realizedPnlDec = saleProceedsDec.minus(costBasisSoldDec);
  const newAvgPriceDec = finalQtyDec.gt(0) ? oldAvgPriceDec : new Decimal(0);
  const investedDec = finalQtyDec.gt(0) ? finalQtyDec.times(oldAvgPriceDec) : new Decimal(0);
  const variationDec = newAvgPriceDec.minus(oldAvgPriceDec);
  const roundedVariationCents = variationDec
    .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
    .toNumber();

  return {
    transactionType,
    hasUnitPrice,
    isInvalidQuantity: false,
    oldQty,
    finalQty,
    oldAvgPriceCents,
    newAvgPriceCents: newAvgPriceDec.toDecimalPlaces(4, Decimal.ROUND_HALF_UP).toNumber(),
    pmVariationCents: roundedVariationCents,
    pmDirection:
      roundedVariationCents > 0 ? 'up' : roundedVariationCents < 0 ? 'down' : 'unchanged',
    oldTotalCostCents,
    investedCents: investedDec.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    grossCents,
    feesCents: safeFeesCents,
    operationTotalCents: clampedProceedsCents,
    cashFlowCents: clampedProceedsCents,
    realizedPnlCents: realizedPnlDec.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
  };
}
