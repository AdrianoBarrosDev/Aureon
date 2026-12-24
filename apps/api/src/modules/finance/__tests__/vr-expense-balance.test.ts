import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  closeDatabase,
  createDatabaseConnection,
  getDatabase,
  setDatabase,
} from '../../../database/connection.js';
import { runMigrations } from '../../../database/migrator.js';
import { seedDefaultsForNewUser } from '../../auth/user-seed.service.js';
import { CreditCardService } from '../../credit-cards/services/credit-card.service.js';
import { DashboardService } from '../../dashboard/services/dashboard.service.js';
import { FinanceService } from '../services/finance.service.js';

function createTestUser(): {
  userId: string;
  salaryCategoryId: string;
  foodCategoryId: string;
  housingCategoryId: string;
} {
  const db = getDatabase();
  const userId = 'test-user-vr-balance';
  db.prepare(
    `INSERT INTO users (id, name, username, email, password_hash, role)
     VALUES (?, ?, ?, ?, ?, 'admin')`,
  ).run(userId, 'VR Tester', 'vr_tester', 'vr_tester@aureon.test', 'hash');

  seedDefaultsForNewUser(db, userId);

  const financeService = new FinanceService(db);
  const categories = financeService.listCategories(userId);
  const salary = categories.find((c) => c.name === 'Salário' && c.category_type === 'income')!;
  const food = categories.find((c) => c.name === 'Alimentação' && c.category_type === 'expense')!;
  const housing = categories.find((c) => c.name === 'Moradia' && c.category_type === 'expense')!;

  return {
    userId,
    salaryCategoryId: salary.id,
    foodCategoryId: food.id,
    housingCategoryId: housing.id,
  };
}

describe('Despesas no Cartão VR vs Saldo em Conta', () => {
  beforeEach(() => {
    const db = createDatabaseConnection(':memory:');
    runMigrations(db);
    setDatabase(db);
  });

  afterEach(() => {
    closeDatabase();
  });

  it('desconta despesa avulsa no VR apenas do saldo do cartão VR sem alterar o saldo em conta nem o dashboard', () => {
    const db = getDatabase();
    const { userId, salaryCategoryId, foodCategoryId } = createTestUser();
    const financeService = new FinanceService(db);
    const creditCardService = new CreditCardService(db);
    const dashboardService = new DashboardService(db);

    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;
    const currentMonth = `${year}-${String(month).padStart(2, '0')}`;
    const refDate = `${currentMonth}-15`;

    // Receita em conta: R$ 5.000,00
    financeService.createIncome(userId, {
      category_id: salaryCategoryId,
      description: 'Salário',
      amount_cents: 500_000,
      received_date: `${currentMonth}-05`,
    });

    // Cartão VR com saldo inicial de R$ 1.500,00 e recarga futura no dia 28 (ainda não creditada em refDate)
    const vrCard = creditCardService.createCard(userId, {
      name: 'VR Refeição',
      brand: 'vr',
      last_four: '4321',
      limit_cents: 95_000,
      initial_balance_cents: 150_000,
      recharge_day: 28,
    });

    const summaryBefore = financeService.getSummary(userId, year, month, refDate);
    expect(summaryBefore.available_cash.available_cash_cents).toBe(500_000);

    const vrBefore = creditCardService
      .listCards(userId, refDate)
      .cards.find((c) => c.id === vrCard.id)!;
    expect(vrBefore.available_limit_cents).toBe(150_000);

    // Lançamento de despesa no VR (payload padrão vindo da tela de Finanças ou Cartões)
    const vrExpense = financeService.createExpense(userId, {
      category_id: foodCategoryId,
      description: 'Almoço Restaurante',
      amount_cents: 6_500,
      expense_date: `${currentMonth}-10`,
      payment_status: 'pending',
      credit_card_id: vrCard.id,
    });
    expect(vrExpense.payment_status).toBe('paid');

    // Saldo do VR deve reduzir de R$ 1.500,00 para R$ 1.435,00
    const vrAfter = creditCardService
      .listCards(userId, refDate)
      .cards.find((c) => c.id === vrCard.id)!;
    expect(vrAfter.available_limit_cents).toBe(143_500);
    expect(vrAfter.used_limit_cents).toBe(6_500);

    // Saldo em conta deve permanecer intacto em R$ 5.000,00
    const summaryAfter = financeService.getSummary(userId, year, month, refDate);
    expect(summaryAfter.available_cash.available_cash_cents).toBe(500_000);
    expect(summaryAfter.available_cash.total_expenses_paid_cents).toBe(0);
    expect(summaryAfter.open_invoices_total_cents).toBe(0);
    expect(summaryAfter.monthly_account_expenses_cents).toBe(0);
    expect(summaryAfter.monthly_card_expenses_cents).toBe(6_500);

    // Não deve gerar outflow em cash_transactions para a despesa do VR
    const outflows = financeService.listTransactions(userId, { transactionType: 'outflow' });
    expect(outflows).toHaveLength(0);

    // Dashboard (resumo e evolução) também mantém saldo em conta e patrimônio intactos
    const dashSummary = dashboardService.getSummary(userId, refDate);
    expect(dashSummary.patrimony.cash_balance_cents).toBe(500_000);
    expect(dashSummary.patrimony.total_patrimony_cents).toBe(500_000);

    const dashEvolution = dashboardService.getEvolution(userId, '30d', refDate);
    const lastPoint = dashEvolution.points[dashEvolution.points.length - 1]!;
    expect(lastPoint.cash_balance_cents).toBe(500_000);
    expect(lastPoint.total_patrimony_cents).toBe(500_000);
  });

  it('mantém saldo em conta inalterado ao editar ou excluir uma despesa no VR', () => {
    const db = getDatabase();
    const { userId, salaryCategoryId, foodCategoryId } = createTestUser();
    const financeService = new FinanceService(db);
    const creditCardService = new CreditCardService(db);

    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;
    const currentMonth = `${year}-${String(month).padStart(2, '0')}`;
    const refDate = `${currentMonth}-15`;

    financeService.createIncome(userId, {
      category_id: salaryCategoryId,
      description: 'Salário',
      amount_cents: 400_000,
      received_date: `${currentMonth}-05`,
    });

    const vrCard = creditCardService.createCard(userId, {
      name: 'Alelo VR',
      brand: 'vr',
      last_four: '9988',
      limit_cents: 80_000,
      initial_balance_cents: 100_000,
      recharge_day: 28,
    });

    const exp = financeService.createExpense(userId, {
      category_id: foodCategoryId,
      description: 'Mercado VR',
      amount_cents: 25_000,
      expense_date: `${currentMonth}-08`,
      credit_card_id: vrCard.id,
    });

    // Edita o valor para R$ 400,00
    financeService.updateExpense(userId, exp.id, {
      amount_cents: 40_000,
    });

    expect(
      creditCardService.listCards(userId, refDate).cards.find((c) => c.id === vrCard.id)!
        .available_limit_cents,
    ).toBe(60_000);
    expect(
      financeService.getSummary(userId, year, month, refDate).available_cash.available_cash_cents,
    ).toBe(400_000);

    // Exclui a despesa do VR -> restaura saldo do VR sem mexer no saldo em conta
    financeService.deleteExpense(userId, exp.id);

    expect(
      creditCardService.listCards(userId, refDate).cards.find((c) => c.id === vrCard.id)!
        .available_limit_cents,
    ).toBe(100_000);
    expect(
      financeService.getSummary(userId, year, month, refDate).available_cash.available_cash_cents,
    ).toBe(400_000);
  });

  it('não reduz saldo em conta nem infla faturas em aberto com despesas recorrentes (atuais ou futuras) no VR', () => {
    const db = getDatabase();
    const { userId, salaryCategoryId, foodCategoryId } = createTestUser();
    const financeService = new FinanceService(db);
    const creditCardService = new CreditCardService(db);

    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;
    const currentMonth = `${year}-${String(month).padStart(2, '0')}`;
    const refDate = `${currentMonth}-15`;

    financeService.createIncome(userId, {
      category_id: salaryCategoryId,
      description: 'Salário',
      amount_cents: 600_000,
      received_date: `${currentMonth}-05`,
    });

    const vrCard = creditCardService.createCard(userId, {
      name: 'Sodexo VR',
      brand: 'vr',
      last_four: '7766',
      limit_cents: 100_000,
      initial_balance_cents: 200_000,
      recharge_day: 28,
    });

    // Despesa recorrente no mês atual (criada como paid)
    financeService.createExpense(userId, {
      category_id: foodCategoryId,
      description: 'Marmita mensal',
      amount_cents: 30_000,
      expense_date: `${currentMonth}-10`,
      recurrence: 'monthly',
      credit_card_id: vrCard.id,
    });

    // Despesa recorrente futura (criada como pending)
    const futureVrExp = financeService.createExpense(userId, {
      category_id: foodCategoryId,
      description: 'Assinatura café futuro',
      amount_cents: 15_000,
      expense_date: '2099-05-10',
      recurrence: 'monthly',
      credit_card_id: vrCard.id,
    });
    expect(futureVrExp.payment_status).toBe('pending');

    const summary = financeService.getSummary(userId, year, month, refDate);
    expect(summary.available_cash.available_cash_cents).toBe(600_000);
    expect(summary.open_invoices_total_cents).toBe(0);

    const vrAfter = creditCardService
      .listCards(userId, refDate)
      .cards.find((c) => c.id === vrCard.id)!;
    expect(vrAfter.available_limit_cents).toBe(170_000);
  });

  it('mantém desconto normal em conta para despesas diretas em conta e faturas pagas de cartão de crédito tradicional', () => {
    const db = getDatabase();
    const { userId, salaryCategoryId, foodCategoryId, housingCategoryId } = createTestUser();
    const financeService = new FinanceService(db);
    const creditCardService = new CreditCardService(db);

    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;
    const currentMonth = `${year}-${String(month).padStart(2, '0')}`;
    const refDate = `${currentMonth}-20`;

    financeService.createIncome(userId, {
      category_id: salaryCategoryId,
      description: 'Salário',
      amount_cents: 500_000,
      received_date: `${currentMonth}-05`,
    });

    const vrCard = creditCardService.createCard(userId, {
      name: 'VR Benefício',
      brand: 'vr',
      last_four: '1111',
      limit_cents: 90_000,
      initial_balance_cents: 100_000,
      recharge_day: 28,
    });

    const creditCard = creditCardService.createCard(userId, {
      name: 'Visa Platinum',
      brand: 'visa',
      last_four: '2222',
      limit_cents: 300_000,
      closing_day: 25,
      due_day: 5,
    });

    // 1. Despesa em conta paga: R$ 1.000,00 -> desconta da conta (500_000 -> 400_000)
    financeService.createExpense(userId, {
      category_id: housingCategoryId,
      description: 'Aluguel',
      amount_cents: 100_000,
      expense_date: `${currentMonth}-06`,
      payment_status: 'paid',
    });

    // 2. Despesa no VR: R$ 200,00 -> desconta APENAS do VR (100_000 -> 80_000), conta segue em 400_000
    financeService.createExpense(userId, {
      category_id: foodCategoryId,
      description: 'Almoço VR',
      amount_cents: 20_000,
      expense_date: `${currentMonth}-08`,
      credit_card_id: vrCard.id,
    });

    // 3. Despesa no cartão de crédito tradicional: R$ 500,00 (pendente) -> não desconta da conta ainda, entra em open_invoices_total_cents
    financeService.createExpense(userId, {
      category_id: foodCategoryId,
      description: 'Jantar Cartão',
      amount_cents: 50_000,
      expense_date: `${currentMonth}-10`,
      credit_card_id: creditCard.id,
    });

    const summaryBeforePay = financeService.getSummary(userId, year, month, refDate);
    expect(summaryBeforePay.available_cash.available_cash_cents).toBe(400_000);
    expect(summaryBeforePay.open_invoices_total_cents).toBe(50_000);

    // 4. Pagar fatura do cartão tradicional -> agora desconta R$ 500,00 da conta (400_000 -> 350_000)
    creditCardService.payInvoice(userId, creditCard.id, currentMonth, {
      paid_date: `${currentMonth}-15`,
    });

    const summaryAfterPay = financeService.getSummary(userId, year, month, refDate);
    expect(summaryAfterPay.available_cash.available_cash_cents).toBe(350_000);
    expect(summaryAfterPay.open_invoices_total_cents).toBe(0);

    // Saldo do VR permanece R$ 800,00
    const vrState = creditCardService
      .listCards(userId, refDate)
      .cards.find((c) => c.id === vrCard.id)!;
    expect(vrState.available_limit_cents).toBe(80_000);

    // Tentar pagar ou reabrir fatura de cartão VR deve lançar erro de regra de negócio
    expect(() => creditCardService.payInvoice(userId, vrCard.id, currentMonth)).toThrow(
      'Cartões VR não possuem fatura para pagamento em conta',
    );
    expect(() => creditCardService.reopenInvoice(userId, vrCard.id, currentMonth)).toThrow(
      'Cartões VR não possuem fatura para reabertura',
    );
  });

  it('isola a recarga mensal automática do VR apenas no saldo do cartão VR sem somar no Saldo em Conta nem gerar inflow em cash_transactions', () => {
    const db = getDatabase();
    const { userId, salaryCategoryId, foodCategoryId } = createTestUser();
    const financeService = new FinanceService(db);
    const creditCardService = new CreditCardService(db);
    const dashboardService = new DashboardService(db);

    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;
    const currentMonth = `${year}-${String(month).padStart(2, '0')}`;
    const refAfterRecharge = `${currentMonth}-28`;

    // Receita em conta: R$ 5.000,00
    financeService.createIncome(userId, {
      category_id: salaryCategoryId,
      description: 'Salário',
      amount_cents: 500_000,
      received_date: `${currentMonth}-05`,
    });

    // Cartão VR com saldo inicial R$ 1.500,00 e recarga mensal R$ 950,00 no dia 10 (já vencida em refAfterRecharge)
    const vrCard = creditCardService.createCard(userId, {
      name: 'VR Benefício',
      brand: 'vr',
      last_four: '5544',
      limit_cents: 95_000,
      initial_balance_cents: 150_000,
      recharge_day: 10,
    });

    // Antes do dia da recarga (dia 08): VR tem apenas o saldo inicial (150_000) e conta tem 500_000
    const vrBeforeRecharge = creditCardService
      .listCards(userId, `${currentMonth}-08`)
      .cards.find((c) => c.id === vrCard.id)!;
    expect(vrBeforeRecharge.available_limit_cents).toBe(150_000);
    expect(
      financeService.getSummary(userId, year, month, `${currentMonth}-08`).available_cash
        .available_cash_cents,
    ).toBe(500_000);

    // Após o dia da recarga (dia 28): VR soma R$ 950,00 (245_000), mas Saldo em Conta continua exatamente R$ 5.000,00
    const vrAfterRecharge = creditCardService
      .listCards(userId, refAfterRecharge)
      .cards.find((c) => c.id === vrCard.id)!;
    expect(vrAfterRecharge.available_limit_cents).toBe(245_000);

    const summaryAfterRecharge = financeService.getSummary(userId, year, month, refAfterRecharge);
    expect(summaryAfterRecharge.available_cash.available_cash_cents).toBe(500_000);
    expect(summaryAfterRecharge.available_cash.total_incomes_cents).toBe(500_000);

    // Dashboard (resumo e evolução) também NÃO soma a recarga VR no caixa nem no patrimônio/contribuições
    const dashSummary = dashboardService.getSummary(userId, refAfterRecharge);
    expect(dashSummary.patrimony.cash_balance_cents).toBe(500_000);
    expect(dashSummary.patrimony.total_patrimony_cents).toBe(500_000);

    const dashEvolution = dashboardService.getEvolution(userId, '30d', refAfterRecharge);
    const lastPoint = dashEvolution.points[dashEvolution.points.length - 1]!;
    expect(lastPoint.cash_balance_cents).toBe(500_000);
    expect(lastPoint.total_patrimony_cents).toBe(500_000);
    expect(lastPoint.cumulative_contributions_cents).toBe(500_000);

    // Editar valor de recarga do cartão VR atualiza o saldo do VR sem gerar inflow em cash_transactions nem alterar conta
    creditCardService.updateCard(userId, vrCard.id, { limit_cents: 110_000 });

    const vrAfterUpdate = creditCardService
      .listCards(userId, refAfterRecharge)
      .cards.find((c) => c.id === vrCard.id)!;
    expect(vrAfterUpdate.available_limit_cents).toBe(260_000);

    expect(
      financeService.getSummary(userId, year, month, refAfterRecharge).available_cash
        .available_cash_cents,
    ).toBe(500_000);

    // cash_transactions deve conter APENAS o salário (1 inflow), nunca a recarga VR
    const inflows = financeService.listTransactions(userId, { transactionType: 'inflow' });
    expect(inflows).toHaveLength(1);
    expect(inflows[0]!.description).toBe('Salário');

    // Lançar despesa no VR após a recarga desconta apenas do VR (260_000 -> 240_000), mantendo conta em 500_000
    financeService.createExpense(userId, {
      category_id: foodCategoryId,
      description: 'Supermercado VR',
      amount_cents: 20_000,
      expense_date: `${currentMonth}-15`,
      credit_card_id: vrCard.id,
    });

    expect(
      creditCardService.listCards(userId, refAfterRecharge).cards.find((c) => c.id === vrCard.id)!
        .available_limit_cents,
    ).toBe(240_000);
    expect(
      financeService.getSummary(userId, year, month, refAfterRecharge).available_cash
        .available_cash_cents,
    ).toBe(500_000);
  });

  it('desconta no livre após faturas e tooltip apenas a fatura do mês corrente (se aberta) e a do próximo mês somente após o vencimento (due_day > closing_day)', () => {
    const db = getDatabase();
    const { userId, salaryCategoryId, housingCategoryId } = createTestUser();
    const financeService = new FinanceService(db);
    const creditCardService = new CreditCardService(db);
    const dashboardService = new DashboardService(db);

    // Receita em conta: R$ 5.000,00
    financeService.createIncome(userId, {
      category_id: salaryCategoryId,
      description: 'Salário',
      amount_cents: 500_000,
      received_date: '2026-07-05',
    });

    // Cartão fecha dia 10 e vence dia 20 -> fatura 2026-07 vence em 2026-07-20
    const card = creditCardService.createCard(userId, {
      name: 'Nubank Black',
      brand: 'mastercard',
      last_four: '4321',
      limit_cents: 200_000,
      closing_day: 10,
      due_day: 20,
    });

    // Recorrência mensal no cartão dia 05: R$ 50,00 (cai em 2026-07, 2026-08, 2026-09...)
    financeService.createExpense(userId, {
      category_id: housingCategoryId,
      description: 'Streaming Mensal',
      amount_cents: 5_000,
      expense_date: '2026-07-05',
      credit_card_id: card.id,
      recurrence: 'monthly',
    });

    // Compra parcelada em 3x de R$ 100,00 (dia 05 < fechamento 10 -> 2026-07, 2026-08, 2026-09)
    financeService.createExpense(userId, {
      category_id: housingCategoryId,
      description: 'Monitor 3x',
      amount_cents: 30_000,
      expense_date: '2026-07-05',
      credit_card_id: card.id,
      installments: 3,
    });

    // Materializa meses futuros (simula navegação na tela de Cartões)
    creditCardService.getInvoiceDetails(userId, card.id, '2026-08', '2026-07-15');
    creditCardService.getInvoiceDetails(userId, card.id, '2026-09', '2026-07-15');

    // Tela de Cartões segue comprometendo todas as parcelas pendentes (3x 10_000) + recorrências até o ciclo atual 2026-08 (2x 5_000) = 40_000
    expect(creditCardService.listCards(userId, '2026-07-15').open_invoices_total_cents).toBe(
      40_000,
    );

    // 1. Antes do vencimento (15/07 <= 20/07): desconta APENAS fatura 2026-07 (5_000 + 10_000 = 15_000)
    const beforeDueFinance = financeService.getSummary(userId, 2026, 7, '2026-07-15');
    const beforeDueDash = dashboardService.getSummary(userId, '2026-07-15');
    expect(beforeDueFinance.open_invoices_total_cents).toBe(15_000);
    expect(beforeDueDash.monthly_operational.open_invoices_total_cents).toBe(15_000);
    expect(beforeDueFinance.open_invoices_breakdown).toHaveLength(1);
    expect(beforeDueFinance.open_invoices_breakdown[0]!.expenses.map((e) => e.invoice_month)).toEqual(
      ['2026-07', '2026-07'],
    );
    expect(beforeDueDash.monthly_operational.open_invoices_breakdown).toEqual(
      beforeDueFinance.open_invoices_breakdown,
    );

    // 2. No próprio dia do vencimento (20/07): ainda não venceu -> continua apenas 2026-07 (15_000)
    const onDueFinance = financeService.getSummary(userId, 2026, 7, '2026-07-20');
    expect(onDueFinance.open_invoices_total_cents).toBe(15_000);

    // 3. Após o vencimento (21/07 > 20/07), com 2026-07 ainda NÃO paga: desconta 2026-07 + 2026-08 (30_000) e ignora 2026-09
    const afterDueUnpaid = financeService.getSummary(userId, 2026, 7, '2026-07-21');
    expect(afterDueUnpaid.open_invoices_total_cents).toBe(30_000);
    expect(afterDueUnpaid.open_invoices_breakdown[0]!.expenses).toHaveLength(4);
    expect(
      afterDueUnpaid.open_invoices_breakdown[0]!.expenses.map((e) => e.invoice_month),
    ).toEqual(['2026-07', '2026-07', '2026-08', '2026-08']);

    // 4. Pagar a fatura 2026-07 em 14/07 (sai R$ 150,00 do saldo em conta: 500_000 -> 485_000)
    creditCardService.payInvoice(userId, card.id, '2026-07', { paid_date: '2026-07-14' });

    // 4a. Antes do vencimento (15/07): 2026-07 já paga (não desconta de novo) e 2026-08 ainda não entra -> 0
    const beforeDuePaid = financeService.getSummary(userId, 2026, 7, '2026-07-15');
    expect(beforeDuePaid.available_cash.available_cash_cents).toBe(485_000);
    expect(beforeDuePaid.open_invoices_total_cents).toBe(0);
    expect(beforeDuePaid.open_invoices_breakdown).toEqual([]);

    // 4b. Após o vencimento (21/07): 2026-07 já paga -> desconta APENAS 2026-08 (5_000 + 10_000 = 15_000), ignora 2026-09
    const afterDuePaid = dashboardService.getSummary(userId, '2026-07-21');
    expect(afterDuePaid.patrimony.cash_balance_cents).toBe(485_000);
    expect(afterDuePaid.monthly_operational.open_invoices_total_cents).toBe(15_000);
    expect(afterDuePaid.monthly_operational.open_invoices_breakdown).toHaveLength(1);
    expect(
      afterDuePaid.monthly_operational.open_invoices_breakdown[0]!.expenses
        .map((e) => `${e.description}@${e.invoice_month}`)
        .sort(),
    ).toEqual(['Monitor 3x@2026-08', 'Streaming Mensal@2026-08']);
  });

  it('identifica corretamente a fatura do mês corrente pelo vencimento quando due_day <= closing_day (ex: fecha 25, vence 5)', () => {
    const db = getDatabase();
    const { userId, salaryCategoryId, housingCategoryId } = createTestUser();
    const financeService = new FinanceService(db);
    const creditCardService = new CreditCardService(db);

    financeService.createIncome(userId, {
      category_id: salaryCategoryId,
      description: 'Salário',
      amount_cents: 500_000,
      received_date: '2026-11-05',
    });

    // Cartão fecha dia 25 e vence dia 5 do mês seguinte:
    // - Fatura 2026-11 vence em 2026-12-05 (mês corrente = dez/2026)
    // - Fatura 2026-12 vence em 2027-01-05 (próximo mês)
    // - Fatura 2027-01 vence em 2027-02-05 (2 meses à frente)
    const card = creditCardService.createCard(userId, {
      name: 'Visa Infinite',
      brand: 'visa',
      last_four: '9876',
      limit_cents: 300_000,
      closing_day: 25,
      due_day: 5,
    });

    // Parcelado em 3x de R$ 100,00 em 2026-11-10 -> faturas 2026-11, 2026-12, 2027-01
    financeService.createExpense(userId, {
      category_id: housingCategoryId,
      description: 'Cadeira 3x',
      amount_cents: 30_000,
      expense_date: '2026-11-10',
      credit_card_id: card.id,
      installments: 3,
    });

    // Em 03/12 (antes do vencimento 05/12): desconta APENAS 2026-11 (10_000)
    const beforeDue = financeService.getSummary(userId, 2026, 12, '2026-12-03');
    expect(beforeDue.open_invoices_total_cents).toBe(10_000);
    expect(beforeDue.open_invoices_breakdown[0]!.expenses.map((e) => e.invoice_month)).toEqual([
      '2026-11',
    ]);

    // Paga a fatura 2026-11 em 05/12 -> saldo em conta cai para 490_000
    creditCardService.payInvoice(userId, card.id, '2026-11', { paid_date: '2026-12-05' });

    // Em 05/12 (dia do vencimento, ainda não passou): 2026-11 já paga e 2026-12 ainda não entra -> 0
    const onDuePaid = financeService.getSummary(userId, 2026, 12, '2026-12-05');
    expect(onDuePaid.available_cash.available_cash_cents).toBe(490_000);
    expect(onDuePaid.open_invoices_total_cents).toBe(0);
    expect(onDuePaid.open_invoices_breakdown).toEqual([]);

    // Em 06/12 e em 24/12 (após vencimento 05/12): entra APENAS 2026-12 (10_000), ignora 2027-01
    const afterDue = financeService.getSummary(userId, 2026, 12, '2026-12-24');
    expect(afterDue.available_cash.available_cash_cents).toBe(490_000);
    expect(afterDue.open_invoices_total_cents).toBe(10_000);
    expect(afterDue.open_invoices_breakdown[0]!.expenses.map((e) => e.invoice_month)).toEqual([
      '2026-12',
    ]);
  });
});
