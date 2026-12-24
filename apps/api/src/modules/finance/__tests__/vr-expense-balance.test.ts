import { beforeEach, describe, expect, it } from 'vitest';
import { prisma } from '../../../database/prisma.js';
import { resetTestDatabase } from '../../../__tests__/helpers/db-test-helper.js';
import { seedDefaultsForNewUser } from '../../auth/user-seed.service.js';
import { CreditCardService } from '../../credit-cards/services/credit-card.service.js';
import { DashboardService } from '../../dashboard/services/dashboard.service.js';
import { FinanceService } from '../services/finance.service.js';

async function createTestUser(): Promise<{
  userId: string;
  salaryCategoryId: string;
  foodCategoryId: string;
  housingCategoryId: string;
}> {
  const userId = 'test-user-vr-balance';
  await prisma.user.create({
    data: {
      id: userId,
      name: 'VR Tester',
      username: 'vr_tester',
      email: 'vr_tester@aureon.test',
      password_hash: 'hash',
      role: 'admin',
    },
  });

  await seedDefaultsForNewUser(prisma, userId);

  const financeService = new FinanceService(prisma);
  const categories = await financeService.listCategories(userId);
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
  beforeEach(async () => {
    await resetTestDatabase();
  });

  it('desconta despesa avulsa no VR apenas do saldo do cartão VR sem alterar o saldo em conta nem o dashboard', async () => {
    const { userId, salaryCategoryId, foodCategoryId } = await createTestUser();
    const financeService = new FinanceService(prisma);
    const creditCardService = new CreditCardService(prisma);
    const dashboardService = new DashboardService(prisma);

    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;
    const currentMonth = `${year}-${String(month).padStart(2, '0')}`;
    const refDate = `${currentMonth}-15`;

    await financeService.createIncome(userId, {
      category_id: salaryCategoryId,
      description: 'Salário',
      amount_cents: 500_000,
      received_date: `${currentMonth}-05`,
    });

    const vrCard = await creditCardService.createCard(userId, {
      name: 'VR Refeição',
      brand: 'vr',
      last_four: '4321',
      limit_cents: 95_000,
      initial_balance_cents: 150_000,
      recharge_day: 28,
    });

    const summaryBefore = await financeService.getSummary(userId, year, month, refDate);
    expect(summaryBefore.available_cash.available_cash_cents).toBe(500_000);

    const vrBefore = (await creditCardService.listCards(userId, refDate)).cards.find(
      (c) => c.id === vrCard.id,
    )!;
    expect(vrBefore.available_limit_cents).toBe(150_000);

    const vrExpense = await financeService.createExpense(userId, {
      category_id: foodCategoryId,
      description: 'Almoço Restaurante',
      amount_cents: 6_500,
      expense_date: `${currentMonth}-10`,
      payment_status: 'pending',
      credit_card_id: vrCard.id,
    });
    expect(vrExpense.payment_status).toBe('paid');

    const vrAfter = (await creditCardService.listCards(userId, refDate)).cards.find(
      (c) => c.id === vrCard.id,
    )!;
    expect(vrAfter.available_limit_cents).toBe(143_500);
    expect(vrAfter.used_limit_cents).toBe(6_500);

    const summaryAfter = await financeService.getSummary(userId, year, month, refDate);
    expect(summaryAfter.available_cash.available_cash_cents).toBe(500_000);
    expect(summaryAfter.available_cash.total_expenses_paid_cents).toBe(0);
    expect(summaryAfter.open_invoices_total_cents).toBe(0);
    expect(summaryAfter.monthly_account_expenses_cents).toBe(0);
    expect(summaryAfter.monthly_card_expenses_cents).toBe(6_500);

    const outflows = await financeService.listTransactions(userId, { transactionType: 'outflow' });
    expect(outflows).toHaveLength(0);

    const dashSummary = await dashboardService.getSummary(userId, refDate);
    expect(dashSummary.patrimony.cash_balance_cents).toBe(500_000);
    expect(dashSummary.patrimony.total_patrimony_cents).toBe(500_000);

    const dashEvolution = await dashboardService.getEvolution(userId, '30d', refDate);
    const lastPoint = dashEvolution.points[dashEvolution.points.length - 1]!;
    expect(lastPoint.cash_balance_cents).toBe(500_000);
    expect(lastPoint.total_patrimony_cents).toBe(500_000);
  });

  it('mantém saldo em conta inalterado ao editar ou excluir uma despesa no VR', async () => {
    const { userId, salaryCategoryId, foodCategoryId } = await createTestUser();
    const financeService = new FinanceService(prisma);
    const creditCardService = new CreditCardService(prisma);

    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;
    const currentMonth = `${year}-${String(month).padStart(2, '0')}`;
    const refDate = `${currentMonth}-15`;

    await financeService.createIncome(userId, {
      category_id: salaryCategoryId,
      description: 'Salário',
      amount_cents: 400_000,
      received_date: `${currentMonth}-05`,
    });

    const vrCard = await creditCardService.createCard(userId, {
      name: 'Alelo VR',
      brand: 'vr',
      last_four: '9988',
      limit_cents: 80_000,
      initial_balance_cents: 100_000,
      recharge_day: 28,
    });

    const exp = await financeService.createExpense(userId, {
      category_id: foodCategoryId,
      description: 'Mercado VR',
      amount_cents: 25_000,
      expense_date: `${currentMonth}-08`,
      credit_card_id: vrCard.id,
    });

    await financeService.updateExpense(userId, exp.id, {
      amount_cents: 40_000,
    });

    expect(
      (await creditCardService.listCards(userId, refDate)).cards.find((c) => c.id === vrCard.id)!
        .available_limit_cents,
    ).toBe(60_000);
    expect(
      (await financeService.getSummary(userId, year, month, refDate)).available_cash
        .available_cash_cents,
    ).toBe(400_000);

    await financeService.deleteExpense(userId, exp.id);

    expect(
      (await creditCardService.listCards(userId, refDate)).cards.find((c) => c.id === vrCard.id)!
        .available_limit_cents,
    ).toBe(100_000);
    expect(
      (await financeService.getSummary(userId, year, month, refDate)).available_cash
        .available_cash_cents,
    ).toBe(400_000);
  });

  it('não reduz saldo em conta nem infla faturas em aberto com despesas recorrentes (atuais ou futuras) no VR', async () => {
    const { userId, salaryCategoryId, foodCategoryId } = await createTestUser();
    const financeService = new FinanceService(prisma);
    const creditCardService = new CreditCardService(prisma);

    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;
    const currentMonth = `${year}-${String(month).padStart(2, '0')}`;
    const refDate = `${currentMonth}-15`;

    await financeService.createIncome(userId, {
      category_id: salaryCategoryId,
      description: 'Salário',
      amount_cents: 600_000,
      received_date: `${currentMonth}-05`,
    });

    const vrCard = await creditCardService.createCard(userId, {
      name: 'Sodexo VR',
      brand: 'vr',
      last_four: '7766',
      limit_cents: 100_000,
      initial_balance_cents: 200_000,
      recharge_day: 28,
    });

    await financeService.createExpense(userId, {
      category_id: foodCategoryId,
      description: 'Marmita mensal',
      amount_cents: 30_000,
      expense_date: `${currentMonth}-10`,
      recurrence: 'monthly',
      credit_card_id: vrCard.id,
    });

    const futureVrExp = await financeService.createExpense(userId, {
      category_id: foodCategoryId,
      description: 'Assinatura café futuro',
      amount_cents: 15_000,
      expense_date: '2099-05-10',
      recurrence: 'monthly',
      credit_card_id: vrCard.id,
    });
    expect(futureVrExp.payment_status).toBe('pending');

    const summary = await financeService.getSummary(userId, year, month, refDate);
    expect(summary.available_cash.available_cash_cents).toBe(600_000);
    expect(summary.open_invoices_total_cents).toBe(0);

    const vrAfter = (await creditCardService.listCards(userId, refDate)).cards.find(
      (c) => c.id === vrCard.id,
    )!;
    expect(vrAfter.available_limit_cents).toBe(170_000);
  });

  it('mantém desconto normal em conta para despesas diretas em conta e faturas pagas de cartão de crédito tradicional', async () => {
    const { userId, salaryCategoryId, foodCategoryId, housingCategoryId } = await createTestUser();
    const financeService = new FinanceService(prisma);
    const creditCardService = new CreditCardService(prisma);

    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;
    const currentMonth = `${year}-${String(month).padStart(2, '0')}`;
    const refDate = `${currentMonth}-20`;

    await financeService.createIncome(userId, {
      category_id: salaryCategoryId,
      description: 'Salário',
      amount_cents: 500_000,
      received_date: `${currentMonth}-05`,
    });

    const vrCard = await creditCardService.createCard(userId, {
      name: 'VR Benefício',
      brand: 'vr',
      last_four: '1111',
      limit_cents: 90_000,
      initial_balance_cents: 100_000,
      recharge_day: 28,
    });

    const creditCard = await creditCardService.createCard(userId, {
      name: 'Visa Platinum',
      brand: 'visa',
      last_four: '2222',
      limit_cents: 300_000,
      closing_day: 25,
      due_day: 5,
    });

    await financeService.createExpense(userId, {
      category_id: housingCategoryId,
      description: 'Aluguel',
      amount_cents: 100_000,
      expense_date: `${currentMonth}-06`,
      payment_status: 'paid',
    });

    await financeService.createExpense(userId, {
      category_id: foodCategoryId,
      description: 'Almoço VR',
      amount_cents: 20_000,
      expense_date: `${currentMonth}-08`,
      credit_card_id: vrCard.id,
    });

    await financeService.createExpense(userId, {
      category_id: foodCategoryId,
      description: 'Jantar Cartão',
      amount_cents: 50_000,
      expense_date: `${currentMonth}-10`,
      credit_card_id: creditCard.id,
    });

    const summaryBeforePay = await financeService.getSummary(userId, year, month, refDate);
    expect(summaryBeforePay.available_cash.available_cash_cents).toBe(400_000);
    expect(summaryBeforePay.open_invoices_total_cents).toBe(50_000);

    await creditCardService.payInvoice(userId, creditCard.id, currentMonth, {
      paid_date: `${currentMonth}-15`,
    });

    const summaryAfterPay = await financeService.getSummary(userId, year, month, refDate);
    expect(summaryAfterPay.available_cash.available_cash_cents).toBe(350_000);
    expect(summaryAfterPay.open_invoices_total_cents).toBe(0);

    const vrState = (await creditCardService.listCards(userId, refDate)).cards.find(
      (c) => c.id === vrCard.id,
    )!;
    expect(vrState.available_limit_cents).toBe(80_000);

    await expect(creditCardService.payInvoice(userId, vrCard.id, currentMonth)).rejects.toThrow(
      'Cartões VR não possuem fatura para pagamento em conta',
    );
    await expect(creditCardService.reopenInvoice(userId, vrCard.id, currentMonth)).rejects.toThrow(
      'Cartões VR não possuem fatura para reabertura',
    );
  });

  it('isola a recarga mensal automática do VR apenas no saldo do cartão VR sem somar no Saldo em Conta nem gerar inflow em cash_transactions', async () => {
    const { userId, salaryCategoryId, foodCategoryId } = await createTestUser();
    const financeService = new FinanceService(prisma);
    const creditCardService = new CreditCardService(prisma);
    const dashboardService = new DashboardService(prisma);

    const now = new Date();
    const year = now.getUTCFullYear();
    const month = now.getUTCMonth() + 1;
    const currentMonth = `${year}-${String(month).padStart(2, '0')}`;
    const refAfterRecharge = `${currentMonth}-28`;

    await financeService.createIncome(userId, {
      category_id: salaryCategoryId,
      description: 'Salário',
      amount_cents: 500_000,
      received_date: `${currentMonth}-05`,
    });

    const vrCard = await creditCardService.createCard(userId, {
      name: 'VR Benefício',
      brand: 'vr',
      last_four: '5544',
      limit_cents: 95_000,
      initial_balance_cents: 150_000,
      recharge_day: 10,
    });

    const vrBeforeRecharge = (
      await creditCardService.listCards(userId, `${currentMonth}-08`)
    ).cards.find((c) => c.id === vrCard.id)!;
    expect(vrBeforeRecharge.available_limit_cents).toBe(150_000);
    expect(
      (await financeService.getSummary(userId, year, month, `${currentMonth}-08`)).available_cash
        .available_cash_cents,
    ).toBe(500_000);

    const vrAfterRecharge = (
      await creditCardService.listCards(userId, refAfterRecharge)
    ).cards.find((c) => c.id === vrCard.id)!;
    expect(vrAfterRecharge.available_limit_cents).toBe(245_000);

    const summaryAfterRecharge = await financeService.getSummary(
      userId,
      year,
      month,
      refAfterRecharge,
    );
    expect(summaryAfterRecharge.available_cash.available_cash_cents).toBe(500_000);
    expect(summaryAfterRecharge.available_cash.total_incomes_cents).toBe(500_000);

    const dashSummary = await dashboardService.getSummary(userId, refAfterRecharge);
    expect(dashSummary.patrimony.cash_balance_cents).toBe(500_000);
    expect(dashSummary.patrimony.total_patrimony_cents).toBe(500_000);

    const dashEvolution = await dashboardService.getEvolution(userId, '30d', refAfterRecharge);
    const lastPoint = dashEvolution.points[dashEvolution.points.length - 1]!;
    expect(lastPoint.cash_balance_cents).toBe(500_000);
    expect(lastPoint.total_patrimony_cents).toBe(500_000);
    expect(lastPoint.cumulative_contributions_cents).toBe(500_000);

    await creditCardService.updateCard(userId, vrCard.id, { limit_cents: 110_000 });

    const vrAfterUpdate = (
      await creditCardService.listCards(userId, refAfterRecharge)
    ).cards.find((c) => c.id === vrCard.id)!;
    expect(vrAfterUpdate.available_limit_cents).toBe(260_000);

    expect(
      (await financeService.getSummary(userId, year, month, refAfterRecharge)).available_cash
        .available_cash_cents,
    ).toBe(500_000);

    const inflows = await financeService.listTransactions(userId, { transactionType: 'inflow' });
    expect(inflows).toHaveLength(1);
    expect(inflows[0]!.description).toBe('Salário');

    await financeService.createExpense(userId, {
      category_id: foodCategoryId,
      description: 'Supermercado VR',
      amount_cents: 20_000,
      expense_date: `${currentMonth}-15`,
      credit_card_id: vrCard.id,
    });

    expect(
      (await creditCardService.listCards(userId, refAfterRecharge)).cards.find(
        (c) => c.id === vrCard.id,
      )!.available_limit_cents,
    ).toBe(240_000);
    expect(
      (await financeService.getSummary(userId, year, month, refAfterRecharge)).available_cash
        .available_cash_cents,
    ).toBe(500_000);
  });

  it('desconta no livre após faturas e tooltip apenas a fatura do mês corrente (se aberta) e a do próximo mês somente após o vencimento (due_day > closing_day)', async () => {
    const { userId, salaryCategoryId, housingCategoryId } = await createTestUser();
    const financeService = new FinanceService(prisma);
    const creditCardService = new CreditCardService(prisma);
    const dashboardService = new DashboardService(prisma);

    await financeService.createIncome(userId, {
      category_id: salaryCategoryId,
      description: 'Salário',
      amount_cents: 500_000,
      received_date: '2026-07-05',
    });

    const card = await creditCardService.createCard(userId, {
      name: 'Nubank Black',
      brand: 'mastercard',
      last_four: '4321',
      limit_cents: 200_000,
      closing_day: 10,
      due_day: 20,
    });

    await financeService.createExpense(userId, {
      category_id: housingCategoryId,
      description: 'Streaming Mensal',
      amount_cents: 5_000,
      expense_date: '2026-07-05',
      credit_card_id: card.id,
      recurrence: 'monthly',
    });

    await financeService.createExpense(userId, {
      category_id: housingCategoryId,
      description: 'Monitor 3x',
      amount_cents: 30_000,
      expense_date: '2026-07-05',
      credit_card_id: card.id,
      installments: 3,
    });

    await creditCardService.getInvoiceDetails(userId, card.id, '2026-08', '2026-07-15');
    await creditCardService.getInvoiceDetails(userId, card.id, '2026-09', '2026-07-15');

    expect(
      (await creditCardService.listCards(userId, '2026-07-15')).open_invoices_total_cents,
    ).toBe(40_000);

    const beforeDueFinance = await financeService.getSummary(userId, 2026, 7, '2026-07-15');
    const beforeDueDash = await dashboardService.getSummary(userId, '2026-07-15');
    expect(beforeDueFinance.open_invoices_total_cents).toBe(15_000);
    expect(beforeDueDash.monthly_operational.open_invoices_total_cents).toBe(15_000);
    expect(beforeDueFinance.open_invoices_breakdown).toHaveLength(1);
    expect(
      beforeDueFinance.open_invoices_breakdown[0]!.expenses.map((e) => e.invoice_month),
    ).toEqual(['2026-07', '2026-07']);
    expect(beforeDueDash.monthly_operational.open_invoices_breakdown).toEqual(
      beforeDueFinance.open_invoices_breakdown,
    );

    const onDueFinance = await financeService.getSummary(userId, 2026, 7, '2026-07-20');
    expect(onDueFinance.open_invoices_total_cents).toBe(15_000);

    const afterDueUnpaid = await financeService.getSummary(userId, 2026, 7, '2026-07-21');
    expect(afterDueUnpaid.open_invoices_total_cents).toBe(30_000);
    expect(afterDueUnpaid.open_invoices_breakdown[0]!.expenses).toHaveLength(4);
    expect(
      afterDueUnpaid.open_invoices_breakdown[0]!.expenses.map((e) => e.invoice_month),
    ).toEqual(['2026-07', '2026-07', '2026-08', '2026-08']);

    await creditCardService.payInvoice(userId, card.id, '2026-07', { paid_date: '2026-07-14' });

    const beforeDuePaid = await financeService.getSummary(userId, 2026, 7, '2026-07-15');
    expect(beforeDuePaid.available_cash.available_cash_cents).toBe(485_000);
    expect(beforeDuePaid.open_invoices_total_cents).toBe(0);
    expect(beforeDuePaid.open_invoices_breakdown).toEqual([]);

    const afterDuePaid = await dashboardService.getSummary(userId, '2026-07-21');
    expect(afterDuePaid.patrimony.cash_balance_cents).toBe(485_000);
    expect(afterDuePaid.monthly_operational.open_invoices_total_cents).toBe(15_000);
    expect(afterDuePaid.monthly_operational.open_invoices_breakdown).toHaveLength(1);
    expect(
      afterDuePaid.monthly_operational.open_invoices_breakdown[0]!.expenses
        .map((e) => `${e.description}@${e.invoice_month}`)
        .sort(),
    ).toEqual(['Monitor 3x@2026-08', 'Streaming Mensal@2026-08']);
  });

  it('identifica corretamente a fatura do mês corrente pelo vencimento quando due_day <= closing_day (ex: fecha 25, vence 5)', async () => {
    const { userId, salaryCategoryId, housingCategoryId } = await createTestUser();
    const financeService = new FinanceService(prisma);
    const creditCardService = new CreditCardService(prisma);

    await financeService.createIncome(userId, {
      category_id: salaryCategoryId,
      description: 'Salário',
      amount_cents: 500_000,
      received_date: '2026-11-05',
    });

    const card = await creditCardService.createCard(userId, {
      name: 'Visa Infinite',
      brand: 'visa',
      last_four: '9876',
      limit_cents: 300_000,
      closing_day: 25,
      due_day: 5,
    });

    await financeService.createExpense(userId, {
      category_id: housingCategoryId,
      description: 'Cadeira 3x',
      amount_cents: 30_000,
      expense_date: '2026-11-10',
      credit_card_id: card.id,
      installments: 3,
    });

    const beforeDue = await financeService.getSummary(userId, 2026, 12, '2026-12-03');
    expect(beforeDue.open_invoices_total_cents).toBe(10_000);
    expect(beforeDue.open_invoices_breakdown[0]!.expenses.map((e) => e.invoice_month)).toEqual([
      '2026-11',
    ]);

    await creditCardService.payInvoice(userId, card.id, '2026-11', { paid_date: '2026-12-05' });

    const onDuePaid = await financeService.getSummary(userId, 2026, 12, '2026-12-05');
    expect(onDuePaid.available_cash.available_cash_cents).toBe(490_000);
    expect(onDuePaid.open_invoices_total_cents).toBe(0);
    expect(onDuePaid.open_invoices_breakdown).toEqual([]);

    const afterDue = await financeService.getSummary(userId, 2026, 12, '2026-12-24');
    expect(afterDue.available_cash.available_cash_cents).toBe(490_000);
    expect(afterDue.open_invoices_total_cents).toBe(10_000);
    expect(afterDue.open_invoices_breakdown[0]!.expenses.map((e) => e.invoice_month)).toEqual([
      '2026-12',
    ]);
  });
});
