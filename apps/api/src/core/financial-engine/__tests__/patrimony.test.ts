import { describe, expect, it } from 'vitest';
import {
  calculateNetExternalContributions,
  calculatePatrimonyGrowthDecomposition,
  consolidateTotalPatrimony,
} from '../patrimony.js';

describe('Financial Engine - Patrimony', () => {
  it('consolida patrimônio total somando caixa disponível e valor da carteira', () => {
    const result = consolidateTotalPatrimony(150_000, 350_000);

    expect(result).toEqual({
      cash_balance_cents: 150_000,
      investment_value_cents: 350_000,
      total_patrimony_cents: 500_000,
    });
  });

  it('não duplica patrimônio quando há transferência entre caixa e investimentos', () => {
    // Antes da transferência: R$ 5.000 em caixa + R$ 0 em investimentos = R$ 5.000
    const before = consolidateTotalPatrimony(500_000, 0);

    // Após transferir R$ 2.000 do caixa para compra de ativos ao mesmo valor de mercado
    const after = consolidateTotalPatrimony(300_000, 200_000);

    expect(before.total_patrimony_cents).toBe(500_000);
    expect(after.total_patrimony_cents).toBe(500_000);

    const netContributions = calculateNetExternalContributions([
      { transaction_type: 'investment_deposit', amount_cents: 200_000, reference_type: 'investment' },
    ]);
    expect(netContributions).toBe(0);

    const growth = calculatePatrimonyGrowthDecomposition({
      initial_patrimony_cents: before.total_patrimony_cents,
      final_patrimony_cents: after.total_patrimony_cents,
      net_contributions_cents: netContributions,
    });

    expect(growth.total_growth_cents).toBe(0);
    expect(growth.period_return_cents).toBe(0);
  });

  it('segrega aporte líquido de ganho de capital corretamente', () => {
    // Patrimônio inicial: R$ 10.000
    // Aporte externo (salário): +R$ 2.000, Despesa: -R$ 500 -> aporte líquido = +R$ 1.500
    // Dividendo recebido: +R$ 200 (não é aporte, é rentabilidade)
    // Valorização da carteira: +R$ 300 -> Patrimônio final = R$ 12.000
    const netContributions = calculateNetExternalContributions([
      { transaction_type: 'inflow', amount_cents: 200_000, reference_type: 'income' },
      { transaction_type: 'outflow', amount_cents: 50_000, reference_type: 'expense' },
      { transaction_type: 'inflow', amount_cents: 20_000, reference_type: 'dividend' },
      { transaction_type: 'investment_deposit', amount_cents: 100_000, reference_type: 'investment' },
    ]);

    expect(netContributions).toBe(150_000);

    const decomposition = calculatePatrimonyGrowthDecomposition({
      initial_patrimony_cents: 1_000_000,
      final_patrimony_cents: 1_200_000,
      net_contributions_cents: netContributions,
    });

    expect(decomposition.total_growth_cents).toBe(200_000);
    expect(decomposition.net_contributions_cents).toBe(150_000);
    expect(decomposition.period_return_cents).toBe(50_000);
    expect(decomposition.total_growth_cents).toBe(
      decomposition.net_contributions_cents + decomposition.period_return_cents,
    );
    expect(decomposition.period_return_percent).toBe(4.35);
  });

  it('lida com base inicial zerada sem divisão por zero', () => {
    const decomposition = calculatePatrimonyGrowthDecomposition({
      initial_patrimony_cents: 0,
      final_patrimony_cents: 0,
      net_contributions_cents: 0,
    });

    expect(decomposition.total_growth_cents).toBe(0);
    expect(decomposition.period_return_cents).toBe(0);
    expect(decomposition.period_return_percent).toBe(0);
  });
});
