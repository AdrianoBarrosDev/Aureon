import { Decimal } from 'decimal.js';
import type {
  PortfolioMetricsResult,
  PortfolioPositionMetricInput,
  RealizedPnlInput,
  RealizedPnlResult,
  UnrealizedPnlInput,
  UnrealizedPnlResult,
} from './types.js';

/**
 * Calcula o lucro/prejuízo realizado de uma operação de venda.
 */
export function calculateRealizedPnl(input: RealizedPnlInput): RealizedPnlResult {
  const qty = new Decimal(input.quantity);
  const sellPrice = new Decimal(input.sell_unit_price_cents);
  const fees = new Decimal(input.sell_fees_cents ?? 0);
  const avgPrice = new Decimal(input.average_price_cents);

  const proceeds = qty.times(sellPrice).minus(fees);
  const costBasis = qty.times(avgPrice);
  const realizedPnl = proceeds.minus(costBasis);

  return {
    proceeds_cents: proceeds.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    cost_basis_cents: costBasis.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    realized_pnl_cents: realizedPnl.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
  };
}

/**
 * Calcula o lucro/prejuízo não realizado (marcação a mercado) de uma posição em custódia.
 */
export function calculateUnrealizedPnl(input: UnrealizedPnlInput): UnrealizedPnlResult {
  const qty = new Decimal(input.quantity);
  const avgPrice = new Decimal(input.average_price_cents);
  const currentPrice = new Decimal(input.current_price_cents);

  const marketValue = qty.times(currentPrice);
  const costBasis = qty.times(avgPrice);
  const unrealizedPnl = marketValue.minus(costBasis);

  const unrealizedPnlPercent = costBasis.gt(0)
    ? unrealizedPnl.dividedBy(costBasis).times(100)
    : new Decimal(0);

  return {
    market_value_cents: marketValue.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    cost_basis_cents: costBasis.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    unrealized_pnl_cents: unrealizedPnl.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    unrealized_pnl_percent: unrealizedPnlPercent.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toNumber(),
  };
}

/**
 * Agrega métricas consolidadas da carteira distinguindo aportes (custo investido)
 * de rentabilidade (PnL não realizado e realizado), conforme RN-009 e RN-010.
 *
 * Posições sem cotação de mercado (`current_price_cents === null`) utilizam o preço médio
 * como valor de referência para não distorcer a rentabilidade com -100%.
 */
export function aggregatePortfolioMetrics(
  positions: readonly PortfolioPositionMetricInput[],
): PortfolioMetricsResult {
  let totalMarketValue = new Decimal(0);
  let totalCostBasis = new Decimal(0);
  let totalRealizedPnl = new Decimal(0);

  for (const pos of positions) {
    const qty = new Decimal(pos.quantity);
    const avgPrice = new Decimal(pos.average_price_cents);
    const referencePrice =
      pos.current_price_cents !== null ? new Decimal(pos.current_price_cents) : avgPrice;

    if (qty.gt(0)) {
      totalMarketValue = totalMarketValue.plus(qty.times(referencePrice));
      totalCostBasis = totalCostBasis.plus(qty.times(avgPrice));
    }

    if (pos.realized_pnl_cents !== undefined) {
      totalRealizedPnl = totalRealizedPnl.plus(new Decimal(pos.realized_pnl_cents));
    }
  }

  const totalUnrealizedPnl = totalMarketValue.minus(totalCostBasis);
  const totalUnrealizedPnlPercent = totalCostBasis.gt(0)
    ? totalUnrealizedPnl.dividedBy(totalCostBasis).times(100)
    : new Decimal(0);
  const totalPnl = totalUnrealizedPnl.plus(totalRealizedPnl);

  return {
    total_market_value_cents: totalMarketValue.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    total_cost_basis_cents: totalCostBasis.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    total_unrealized_pnl_cents: totalUnrealizedPnl
      .toDecimalPlaces(0, Decimal.ROUND_HALF_UP)
      .toNumber(),
    total_unrealized_pnl_percent: totalUnrealizedPnlPercent
      .toDecimalPlaces(2, Decimal.ROUND_HALF_UP)
      .toNumber(),
    total_realized_pnl_cents: totalRealizedPnl.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
    total_pnl_cents: totalPnl.toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber(),
  };
}
