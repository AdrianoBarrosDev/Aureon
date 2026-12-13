import { describe, expect, it } from 'vitest';
import type { PortfolioItem } from '../../types';
import { simulateInvestmentTransaction } from '../simulate-transaction';

function makePosition(overrides: Partial<PortfolioItem> = {}): PortfolioItem {
  return {
    asset: {
      id: 'asset-1',
      ticker: 'NVDC34.SA',
      name: 'NVIDIA',
      asset_type: 'bdr',
      description: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    },
    quantity: 100,
    average_price_cents: 3250,
    total_cost_cents: 325000,
    current_price_cents: 3500,
    price_reference_date: '2026-12-12',
    price_source: 'manual',
    market_value_cents: 350000,
    unrealized_pnl_cents: 25000,
    unrealized_pnl_percent: 7.69,
    realized_pnl_cents: 0,
    allocation_percent: 100,
    ...overrides,
  };
}

describe('simulateInvestmentTransaction', () => {
  it('simula compra inicial de ativo sem posição prévia incorporando taxas ao PM', () => {
    const result = simulateInvestmentTransaction({
      position: undefined,
      transactionType: 'buy',
      quantity: 10,
      unitPriceCents: 2000,
      feesCents: 500,
    });

    expect(result.isInvalidQuantity).toBe(false);
    expect(result.oldQty).toBe(0);
    expect(result.finalQty).toBe(10);
    expect(result.grossCents).toBe(20000);
    expect(result.operationTotalCents).toBe(20500);
    expect(result.investedCents).toBe(20500);
    expect(result.newAvgPriceCents).toBe(2050);
    expect(result.pmDirection).toBe('up');
    expect(result.cashFlowCents).toBe(20500);
    expect(result.realizedPnlCents).toBe(0);
  });

  it('simula compra com redução de preço médio em posição existente', () => {
    const result = simulateInvestmentTransaction({
      position: makePosition({ quantity: 100, average_price_cents: 4000, total_cost_cents: 400000 }),
      transactionType: 'buy',
      quantity: 100,
      unitPriceCents: 3000,
      feesCents: 0,
    });

    expect(result.finalQty).toBe(200);
    expect(result.investedCents).toBe(700000);
    expect(result.newAvgPriceCents).toBe(3500);
    expect(result.pmVariationCents).toBe(-500);
    expect(result.pmDirection).toBe('down');
  });

  it('simula venda parcial preservando o PM e calculando resultado realizado com taxas', () => {
    const result = simulateInvestmentTransaction({
      position: makePosition({ quantity: 100, average_price_cents: 3250, total_cost_cents: 325000 }),
      transactionType: 'sell',
      quantity: 40,
      unitPriceCents: 4000,
      feesCents: 1000,
    });

    expect(result.isInvalidQuantity).toBe(false);
    expect(result.finalQty).toBe(60);
    expect(result.newAvgPriceCents).toBe(3250);
    expect(result.investedCents).toBe(195000);
    expect(result.pmDirection).toBe('unchanged');
    expect(result.grossCents).toBe(160000);
    expect(result.cashFlowCents).toBe(159000);
    // (4000 - 3250) * 40 - 1000 = 30000 - 1000 = 29000
    expect(result.realizedPnlCents).toBe(29000);
  });

  it('simula venda total zerando PM e total investido', () => {
    const result = simulateInvestmentTransaction({
      position: makePosition({ quantity: 50, average_price_cents: 3000, total_cost_cents: 150000 }),
      transactionType: 'sell',
      quantity: 50,
      unitPriceCents: 2800,
      feesCents: 500,
    });

    expect(result.isInvalidQuantity).toBe(false);
    expect(result.finalQty).toBe(0);
    expect(result.newAvgPriceCents).toBe(0);
    expect(result.investedCents).toBe(0);
    expect(result.pmVariationCents).toBe(-3000);
    // (2800 - 3000) * 50 - 500 = -10500
    expect(result.realizedPnlCents).toBe(-10500);
  });

  it('marca quantidade inválida quando venda excede custódia disponível', () => {
    const result = simulateInvestmentTransaction({
      position: makePosition({ quantity: 10 }),
      transactionType: 'sell',
      quantity: 11,
      unitPriceCents: 3500,
      feesCents: 0,
    });

    expect(result.isInvalidQuantity).toBe(true);
    expect(result.finalQty).toBe(10);
  });

  it('preserva dados de preço na compra quando preço unitário ainda não foi informado', () => {
    const result = simulateInvestmentTransaction({
      position: makePosition({ quantity: 100, average_price_cents: 3250, total_cost_cents: 325000 }),
      transactionType: 'buy',
      quantity: 50,
      unitPriceCents: 0,
      feesCents: 500,
    });

    expect(result.hasUnitPrice).toBe(false);
    expect(result.isInvalidQuantity).toBe(false);
    expect(result.finalQty).toBe(150);
    expect(result.newAvgPriceCents).toBe(3250);
    expect(result.investedCents).toBe(325000);
    expect(result.pmVariationCents).toBe(0);
    expect(result.pmDirection).toBe('unchanged');
    expect(result.grossCents).toBe(0);
    expect(result.feesCents).toBe(500);
    expect(result.operationTotalCents).toBe(0);
    expect(result.cashFlowCents).toBe(0);
    expect(result.realizedPnlCents).toBe(0);
  });

  it('preserva dados de preço na venda quando preço unitário ainda não foi informado', () => {
    const result = simulateInvestmentTransaction({
      position: makePosition({ quantity: 100, average_price_cents: 3250, total_cost_cents: 325000 }),
      transactionType: 'sell',
      quantity: 100,
      unitPriceCents: 0,
      feesCents: 0,
    });

    expect(result.hasUnitPrice).toBe(false);
    expect(result.isInvalidQuantity).toBe(false);
    expect(result.finalQty).toBe(0);
    expect(result.newAvgPriceCents).toBe(3250);
    expect(result.investedCents).toBe(325000);
    expect(result.pmVariationCents).toBe(0);
    expect(result.realizedPnlCents).toBe(0);
    expect(result.cashFlowCents).toBe(0);
  });

  it('mantém PM e total investido inalterados quando quantidade é zero mesmo com preço e taxas preenchidos', () => {
    const result = simulateInvestmentTransaction({
      position: makePosition({ quantity: 100, average_price_cents: 3250, total_cost_cents: 325000 }),
      transactionType: 'buy',
      quantity: 0,
      unitPriceCents: 3500,
      feesCents: 1000,
    });

    expect(result.hasUnitPrice).toBe(true);
    expect(result.finalQty).toBe(100);
    expect(result.newAvgPriceCents).toBe(3250);
    expect(result.investedCents).toBe(325000);
    expect(result.operationTotalCents).toBe(0);
    expect(result.cashFlowCents).toBe(0);
  });
});
