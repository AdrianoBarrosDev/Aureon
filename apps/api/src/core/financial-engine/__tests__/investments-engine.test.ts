import { describe, expect, it } from 'vitest';
import { DomainError } from '../../errors/domain-error.js';
import { calculatePositionAndAveragePrice } from '../average-price.js';
import {
  aggregatePortfolioMetrics,
  calculateRealizedPnl,
  calculateUnrealizedPnl,
} from '../pnl.js';

describe('Financial Engine - Investments (Average Price & PnL)', () => {
  describe('calculatePositionAndAveragePrice', () => {
    it('deve calcular preço médio ponderado incorporando taxas nas compras', () => {
      // Compra 1: 10 x R$ 20,00 (2000) + R$ 5,00 (500) taxa = 20500 / 10 = 2050
      // Compra 2: 10 x R$ 30,00 (3000) + R$ 5,00 (500) taxa = 30500
      // Total: 20 ações, custo 51000, PM = 2550 (R$ 25,50)
      const result = calculatePositionAndAveragePrice([
        {
          transaction_type: 'buy',
          quantity: 10,
          unit_price_cents: 2000,
          fees_cents: 500,
          transaction_date: '2026-01-10',
        },
        {
          transaction_type: 'buy',
          quantity: 10,
          unit_price_cents: 3000,
          fees_cents: 500,
          transaction_date: '2026-01-20',
        },
      ]);

      expect(result.quantity).toBe(20);
      expect(result.average_price_cents).toBe(2550);
      expect(result.total_cost_cents).toBe(51000);
      expect(result.realized_pnl_cents).toBe(0);
    });

    it('deve ordenar operações cronologicamente mesmo se fornecidas fora de ordem', () => {
      const result = calculatePositionAndAveragePrice([
        {
          transaction_type: 'sell',
          quantity: 5,
          unit_price_cents: 4000,
          fees_cents: 0,
          transaction_date: '2026-02-01',
        },
        {
          transaction_type: 'buy',
          quantity: 10,
          unit_price_cents: 2000,
          fees_cents: 0,
          transaction_date: '2026-01-01',
        },
      ]);

      expect(result.quantity).toBe(5);
      expect(result.average_price_cents).toBe(2000);
      expect(result.realized_pnl_cents).toBe(10000);
    });

    it('deve manter o preço médio inalterado em vendas parciais e zerar ao encerrar posição', () => {
      const partial = calculatePositionAndAveragePrice([
        {
          transaction_type: 'buy',
          quantity: 100,
          unit_price_cents: 1000,
          fees_cents: 1000, // PM = 1010
          transaction_date: '2026-01-05',
        },
        {
          transaction_type: 'sell',
          quantity: 40,
          unit_price_cents: 1500,
          fees_cents: 500,
          transaction_date: '2026-01-15',
        },
      ]);

      expect(partial.quantity).toBe(60);
      expect(partial.average_price_cents).toBe(1010);
      expect(partial.total_cost_cents).toBe(60600);
      // Venda: 40 * 1500 - 500 = 59500; Custo: 40 * 1010 = 40400; PnL = 19100
      expect(partial.realized_pnl_cents).toBe(19100);

      const closed = calculatePositionAndAveragePrice([
        {
          transaction_type: 'buy',
          quantity: 100,
          unit_price_cents: 1000,
          fees_cents: 1000,
          transaction_date: '2026-01-05',
        },
        {
          transaction_type: 'sell',
          quantity: 100,
          unit_price_cents: 1500,
          fees_cents: 500,
          transaction_date: '2026-01-15',
        },
      ]);

      expect(closed.quantity).toBe(0);
      expect(closed.average_price_cents).toBe(0);
      expect(closed.total_cost_cents).toBe(0);
      // Venda: 150000 - 500 = 149500; Custo: 101000; PnL = 48500
      expect(closed.realized_pnl_cents).toBe(48500);
    });

    it('deve lançar DomainError INSUFFICIENT_POSITION quando venda exceder custódia', () => {
      expect(() =>
        calculatePositionAndAveragePrice([
          {
            transaction_type: 'buy',
            quantity: 10,
            unit_price_cents: 1000,
            fees_cents: 0,
            transaction_date: '2026-01-05',
          },
          {
            transaction_type: 'sell',
            quantity: 15,
            unit_price_cents: 1200,
            fees_cents: 0,
            transaction_date: '2026-01-10',
          },
        ]),
      ).toThrowError(DomainError);

      try {
        calculatePositionAndAveragePrice([
          {
            transaction_type: 'sell',
            quantity: 1,
            unit_price_cents: 1000,
            fees_cents: 0,
            transaction_date: '2026-01-05',
          },
        ]);
      } catch (err) {
        expect(err).toBeInstanceOf(DomainError);
        expect((err as DomainError).code).toBe('INSUFFICIENT_POSITION');
      }
    });

    it('deve lidar com quantidades fracionárias com precisão decimal', () => {
      const result = calculatePositionAndAveragePrice([
        {
          transaction_type: 'buy',
          quantity: 0.125,
          unit_price_cents: 100000,
          fees_cents: 0,
          transaction_date: '2026-01-01',
        },
        {
          transaction_type: 'buy',
          quantity: 0.375,
          unit_price_cents: 200000,
          fees_cents: 0,
          transaction_date: '2026-01-02',
        },
      ]);

      expect(result.quantity).toBe(0.5);
      // (12500 + 75000) / 0.5 = 175000
      expect(result.average_price_cents).toBe(175000);
      expect(result.total_cost_cents).toBe(87500);
    });
  });

  describe('calculateRealizedPnl & calculateUnrealizedPnl', () => {
    it('deve calcular PnL realizado e não realizado corretamente', () => {
      const realized = calculateRealizedPnl({
        quantity: 10,
        sell_unit_price_cents: 3500,
        sell_fees_cents: 250,
        average_price_cents: 2500,
      });

      expect(realized.proceeds_cents).toBe(34750);
      expect(realized.cost_basis_cents).toBe(25000);
      expect(realized.realized_pnl_cents).toBe(9750);

      const unrealized = calculateUnrealizedPnl({
        quantity: 20,
        average_price_cents: 2500,
        current_price_cents: 3000,
      });

      expect(unrealized.market_value_cents).toBe(60000);
      expect(unrealized.cost_basis_cents).toBe(50000);
      expect(unrealized.unrealized_pnl_cents).toBe(10000);
      expect(unrealized.unrealized_pnl_percent).toBe(20);
    });
  });

  describe('aggregatePortfolioMetrics', () => {
    it('deve consolidar métricas distinguindo aportes de rentabilidade', () => {
      const metrics = aggregatePortfolioMetrics([
        {
          quantity: 100,
          average_price_cents: 2000,
          current_price_cents: 2500,
          realized_pnl_cents: 5000,
        },
        {
          quantity: 50,
          average_price_cents: 10000,
          current_price_cents: null, // sem cotação, usa preço médio
          realized_pnl_cents: 0,
        },
      ]);

      expect(metrics.total_cost_basis_cents).toBe(700000);
      expect(metrics.total_market_value_cents).toBe(750000);
      expect(metrics.total_unrealized_pnl_cents).toBe(50000);
      expect(metrics.total_unrealized_pnl_percent).toBe(7.14);
      expect(metrics.total_realized_pnl_cents).toBe(5000);
      expect(metrics.total_pnl_cents).toBe(55000);
    });
  });
});
