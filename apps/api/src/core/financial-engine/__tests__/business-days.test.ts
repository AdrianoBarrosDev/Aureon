import { describe, expect, it } from 'vitest';
import {
  calculateFixedIncomeValuation,
  countBusinessDaysBetween,
  isBrazilianBusinessDay,
} from '../business-days.js';

describe('Business Days & Fixed Income Engine', () => {
  it('identifica fins de semana e feriados nacionais brasileiros como não úteis', () => {
    expect(isBrazilianBusinessDay('2026-12-05')).toBe(false); // Sábado
    expect(isBrazilianBusinessDay('2026-12-06')).toBe(false); // Domingo
    expect(isBrazilianBusinessDay('2026-12-25')).toBe(false); // Natal
    expect(isBrazilianBusinessDay('2026-01-01')).toBe(false); // Confraternização Universal
    expect(isBrazilianBusinessDay('2026-04-03')).toBe(false); // Sexta-Feira Santa 2026
    expect(isBrazilianBusinessDay('2026-12-07')).toBe(true); // Segunda-feira útil
  });

  it('conta apenas dias úteis entre duas datas', () => {
    // Quinta 2026-12-03 até Segunda 2026-12-07 -> Sexta (04) e Segunda (07) = 2 dias úteis
    expect(countBusinessDaysBetween('2026-12-03', '2026-12-07')).toBe(2);
    expect(countBusinessDaysBetween('2026-12-07', '2026-12-07')).toBe(0);
  });

  it('calcula rendimento diário composto de CDB 100% CDI apenas em dias úteis', () => {
    const result = calculateFixedIncomeValuation(
      {
        principal_cents: 100_000, // R$ 1.000,00
        indexer: 'cdi',
        rate_value: 100,
        application_date: '2026-12-03',
        maturity_date: null,
      },
      14.15,
      '2026-12-07',
    );

    expect(result.business_days).toBe(2);
    expect(result.current_value_cents).toBeGreaterThan(100_000);
    expect(result.yield_cents).toBe(result.current_value_cents - 100_000);
  });
});
