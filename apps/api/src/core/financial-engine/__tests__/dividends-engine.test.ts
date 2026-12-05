import { describe, expect, it } from 'vitest';
import { DomainError } from '../../errors/domain-error.js';
import {
  aggregatePassiveIncome,
  calculateDividendTotal,
  calculateEligiblePositionOnDate,
} from '../dividends.js';

describe('Financial Engine - Dividends', () => {
  describe('calculateDividendTotal', () => {
    it('calcula o total em centavos com precisão decimal e arredondamento HALF_UP', () => {
      // 100 cotas * 85.5 centavos (R$ 0,855) = 8550 centavos (R$ 85,50)
      expect(calculateDividendTotal(85.5, 100)).toBe(8550);

      // 3 cotas * 10.5 centavos = 31.5 -> 32 centavos
      expect(calculateDividendTotal(10.5, 3)).toBe(32);
    });

    it('lança DomainError quando valor por cota ou quantidade são <= 0 ou total < 1 centavo', () => {
      expect(() => calculateDividendTotal(0, 10)).toThrow(DomainError);
      expect(() => calculateDividendTotal(100, 0)).toThrow(DomainError);
      expect(() => calculateDividendTotal(-50, 10)).toThrow(DomainError);
      expect(() => calculateDividendTotal(0.1, 1)).toThrow(DomainError);
    });
  });

  describe('calculateEligiblePositionOnDate', () => {
    it('considera apenas operações até a data-com (inclusive)', () => {
      const transactions = [
        {
          transaction_type: 'buy' as const,
          quantity: 100,
          unit_price_cents: 1000,
          fees_cents: 0,
          transaction_date: '2026-01-10',
        },
        {
          transaction_type: 'sell' as const,
          quantity: 20,
          unit_price_cents: 1200,
          fees_cents: 0,
          transaction_date: '2026-02-05',
        },
        {
          transaction_type: 'buy' as const,
          quantity: 50,
          unit_price_cents: 1100,
          fees_cents: 0,
          transaction_date: '2026-02-20',
        },
      ];

      expect(calculateEligiblePositionOnDate(transactions, '2026-01-09')).toBe(0);
      expect(calculateEligiblePositionOnDate(transactions, '2026-01-10')).toBe(100);
      expect(calculateEligiblePositionOnDate(transactions, '2026-02-05')).toBe(80);
      expect(calculateEligiblePositionOnDate(transactions, '2026-02-19')).toBe(80);
      expect(calculateEligiblePositionOnDate(transactions, '2026-02-20')).toBe(130);
    });
  });

  describe('aggregatePassiveIncome', () => {
    it('segrega pagos de previstos, ignora cancelados e calcula projeções de 30/60 dias', () => {
      const result = aggregatePassiveIncome(
        [
          {
            total_amount_cents: 10000,
            payment_date: '2026-01-15',
            payment_status: 'paid',
          },
          {
            total_amount_cents: 20000,
            payment_date: '2026-03-10',
            payment_status: 'paid',
          },
          {
            total_amount_cents: 5000,
            payment_date: '2026-03-25',
            payment_status: 'announced',
          },
          {
            total_amount_cents: 7000,
            payment_date: '2026-04-20',
            payment_status: 'pending',
          },
          {
            total_amount_cents: 99999,
            payment_date: '2026-03-18',
            payment_status: 'cancelled',
          },
        ],
        2026,
        '2026-03-15',
      );

      expect(result.year).toBe(2026);
      expect(result.total_received_year_cents).toBe(30000);
      expect(result.total_received_month_cents).toBe(20000);
      expect(result.monthly_average_cents).toBe(10000); // 30000 / 3 meses decorridos
      expect(result.projected_30_days_cents).toBe(5000); // 2026-03-25 <= 2026-04-14
      expect(result.projected_60_days_cents).toBe(12000); // 5000 + 7000 (2026-04-20 <= 2026-05-14)
      expect(result.total_projected_cents).toBe(12000);

      expect(result.monthly_breakdown).toHaveLength(12);
      expect(result.monthly_breakdown[0]).toEqual({
        month: 1,
        received_cents: 10000,
        projected_cents: 0,
      });
      expect(result.monthly_breakdown[2]).toEqual({
        month: 3,
        received_cents: 20000,
        projected_cents: 5000,
      });
      expect(result.monthly_breakdown[3]).toEqual({
        month: 4,
        received_cents: 0,
        projected_cents: 7000,
      });
    });
  });
});
