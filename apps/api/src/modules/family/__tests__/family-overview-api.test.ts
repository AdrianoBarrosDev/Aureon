import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../app.js';
import { prisma } from '../../../database/prisma.js';
import {
  authRateLimiter,
  generalRateLimiter,
  sensitiveRateLimiter,
} from '../../../middlewares/rate-limiter.js';
import {
  createTestAdminAndLogin,
  registerAndLoginUser,
} from '../../../__tests__/helpers/auth-test-helper.js';
import { resetTestDatabase } from '../../../__tests__/helpers/db-test-helper.js';

async function getCategoryId(
  app: ReturnType<typeof createApp>,
  cookie: string,
  name: string,
  type: 'income' | 'expense',
): Promise<string> {
  const res = await request(app).get('/api/v1/finance/categories').set('Cookie', cookie);
  const categories = res.body.data as Array<{
    id: string;
    name: string;
    category_type: string;
  }>;
  const found = categories.find(
    (c) => c.category_type === type && c.name.toLowerCase() === name.toLowerCase(),
  );
  if (!found) {
    throw new Error(`Category ${name} (${type}) not found`);
  }
  return found.id;
}

describe('Family Overview API — Finance & Credit Cards', () => {
  beforeEach(async () => {
    await resetTestDatabase();
    generalRateLimiter.reset();
    authRateLimiter.reset();
    sensitiveRateLimiter.reset();
  });

  it('impõe isolamento estrito: sem família (403), membro (403) e outra família (404)', async () => {
    const app = createApp();
    const respA = await createTestAdminAndLogin(app, { username: 'resp_a' });
    const memberA = await registerAndLoginUser(app, { username: 'member_a' });
    const outsider = await registerAndLoginUser(app, { username: 'outsider' });
    const respB = await registerAndLoginUser(app, { username: 'resp_b' });

    await request(app)
      .post('/api/v1/family')
      .set('Cookie', respA.cookie)
      .send({ name: 'Família A' });
    const inv = await request(app)
      .post('/api/v1/family/invites')
      .set('Cookie', respA.cookie)
      .send({ identifier: 'member_a', role: 'member' });
    await request(app)
      .post(`/api/v1/family/invites/${inv.body.data.invite.id}/accept`)
      .set('Cookie', memberA.cookie);

    await request(app)
      .post('/api/v1/family')
      .set('Cookie', respB.cookie)
      .send({ name: 'Família B' });

    // respB cria cartão privado
    const cardB = await request(app).post('/api/v1/credit-cards').set('Cookie', respB.cookie).send({
      name: 'Cartão B',
      brand: 'visa',
      last_four: '9999',
      limit_cents: 500000,
      closing_day: 25,
      due_day: 5,
    });
    expect(cardB.status).toBe(201);
    const cardBId = cardB.body.data.id as string;

    const endpoints = [
      '/api/v1/family/dashboard/summary',
      '/api/v1/family/dashboard/evolution?period=6m',
      '/api/v1/family/dashboard/events',
      '/api/v1/family/finance/summary',
      '/api/v1/family/finance/expenses',
      '/api/v1/family/finance/incomes',
      '/api/v1/family/finance/analytics?mode=year&year=2026',
      '/api/v1/family/credit-cards',
      `/api/v1/family/credit-cards/${cardBId}/invoices/2026-04`,
      `/api/v1/family/credit-cards/${cardBId}/analytics?mode=year&year=2026`,
      '/api/v1/family/investments/portfolio',
      '/api/v1/family/investments/fixed-income',
      '/api/v1/family/dividends',
    ];

    for (const url of endpoints) {
      const noFamRes = await request(app).get(url).set('Cookie', outsider.cookie);
      expect(noFamRes.status).toBe(403);
      expect(noFamRes.body.error.code).toBe('FAMILY_REQUIRED');

      const memberRes = await request(app).get(url).set('Cookie', memberA.cookie);
      expect(memberRes.status).toBe(403);
      expect(memberRes.body.error.code).toBe('FAMILY_RESPONSIBLE_REQUIRED');
    }

    // Responsável da Família A tentando filtrar por usuário da Família B -> 404
    const badMember = await request(app)
      .get(`/api/v1/family/finance/summary?memberId=${respB.user.id}`)
      .set('Cookie', respA.cookie);
    expect(badMember.status).toBe(404);
    expect(badMember.body.error.code).toBe('FAMILY_MEMBER_NOT_FOUND');

    // Responsável da Família A tentando acessar cartão da Família B -> 404
    const badCardInv = await request(app)
      .get(`/api/v1/family/credit-cards/${cardBId}/invoices/2026-04`)
      .set('Cookie', respA.cookie);
    expect(badCardInv.status).toBe(404);

    const badCardAnalytics = await request(app)
      .get(`/api/v1/family/credit-cards/${cardBId}/analytics?mode=year&year=2026`)
      .set('Cookie', respA.cookie);
    expect(badCardAnalytics.status).toBe(404);
  });

  it('consolida finanças, categorias normalizadas, VR e cartões com precisão contábil e filtro memberId', async () => {
    const app = createApp();
    const respA = await createTestAdminAndLogin(app, { username: 'joao_resp' });
    const memberB = await registerAndLoginUser(app, { username: 'maria_member' });
    const otherFam = await registerAndLoginUser(app, { username: 'carlos_other' });

    await request(app)
      .post('/api/v1/family')
      .set('Cookie', respA.cookie)
      .send({ name: 'Família Consolidada' });
    const inv = await request(app)
      .post('/api/v1/family/invites')
      .set('Cookie', respA.cookie)
      .send({ identifier: 'maria_member', role: 'member' });
    await request(app)
      .post(`/api/v1/family/invites/${inv.body.data.invite.id}/accept`)
      .set('Cookie', memberB.cookie);

    // Outra família lança valor grande que NÃO deve aparecer
    const otherIncomeCat = await getCategoryId(app, otherFam.cookie, 'Salário', 'income');
    await request(app).post('/api/v1/finance/incomes').set('Cookie', otherFam.cookie).send({
      category_id: otherIncomeCat,
      description: 'Receita Externa',
      amount_cents: 9999900,
      received_date: '2026-04-01',
    });

    // João: receita 5000, despesa conta Alimentação 800, cartão crédito (compra 2x de 600 -> 300/mês)
    const joaoSalaryCat = await getCategoryId(app, respA.cookie, 'Salário', 'income');
    const joaoFoodCat = await getCategoryId(app, respA.cookie, 'Alimentação', 'expense');
    await request(app).post('/api/v1/finance/incomes').set('Cookie', respA.cookie).send({
      category_id: joaoSalaryCat,
      description: 'Salário João',
      amount_cents: 500000,
      received_date: '2026-04-02',
    });
    await request(app).post('/api/v1/finance/expenses').set('Cookie', respA.cookie).send({
      category_id: joaoFoodCat,
      description: 'Supermercado João',
      amount_cents: 80000,
      expense_date: '2026-04-05',
      payment_status: 'paid',
    });

    const joaoCard = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', respA.cookie)
      .send({
        name: 'Nubank João',
        brand: 'mastercard',
        last_four: '1111',
        limit_cents: 300000,
        closing_day: 25,
        due_day: 5,
      });
    const joaoCardId = joaoCard.body.data.id as string;

    await request(app).post('/api/v1/finance/expenses').set('Cookie', respA.cookie).send({
      category_id: joaoFoodCat,
      description: 'Restaurante Parcelado',
      amount_cents: 60000,
      expense_date: '2026-04-10',
      credit_card_id: joaoCardId,
      installments: 2,
    });

    // Maria: receita 3000, categoria custom "alimentação " (case/trim), despesa conta 400 + cartão VR
    const mariaSalaryCat = await getCategoryId(app, memberB.cookie, 'Salário', 'income');
    const mariaCustomFood = await request(app)
      .post('/api/v1/finance/categories')
      .set('Cookie', memberB.cookie)
      .send({ name: ' alimentação ', category_type: 'expense', color: '#FF9900' });
    const mariaCustomFoodId = mariaCustomFood.body.data.id as string;

    await request(app).post('/api/v1/finance/incomes').set('Cookie', memberB.cookie).send({
      category_id: mariaSalaryCat,
      description: 'Salário Maria',
      amount_cents: 300000,
      received_date: '2026-04-03',
    });
    await request(app).post('/api/v1/finance/expenses').set('Cookie', memberB.cookie).send({
      category_id: mariaCustomFoodId,
      description: 'Feira Maria',
      amount_cents: 40000,
      expense_date: '2026-04-06',
      payment_status: 'paid',
    });

    const mariaVr = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', memberB.cookie)
      .send({
        name: 'Alelo VR',
        brand: 'vr',
        last_four: '2222',
        limit_cents: 100000,
        initial_balance_cents: 50000,
        recharge_day: 1,
      });
    const mariaVrId = mariaVr.body.data.id as string;

    await request(app).post('/api/v1/finance/expenses').set('Cookie', memberB.cookie).send({
      category_id: mariaCustomFoodId,
      description: 'Almoço VR',
      amount_cents: 10000,
      expense_date: '2026-04-08',
      credit_card_id: mariaVrId,
    });

    // 1. Summary consolidado (referenceDate = 2026-04-20)
    const summaryRes = await request(app)
      .get('/api/v1/family/finance/summary?year=2026&month=4&referenceDate=2026-04-20')
      .set('Cookie', respA.cookie);
    expect(summaryRes.status).toBe(200);
    const summary = summaryRes.body.data;
    // Caixa disponível: João (5000 - 800 = 4200) + Maria (3000 - 400 = 2600; VR excluído do caixa!) = 6800
    expect(summary.available_cash.available_cash_cents).toBe(680000);
    expect(summary.monthly_account_expenses_cents).toBe(120000); // 800 + 400
    expect(summary.monthly_card_expenses_cents).toBe(40000); // 300 (1/2) + 100 (VR)
    expect(summary.open_invoices_total_cents).toBe(30000); // Fatura 2026-04 de João (300)
    expect(summary.open_invoices_breakdown).toHaveLength(1);
    expect(summary.open_invoices_breakdown[0].member.username).toBe('joao_resp');
    expect(summary.spending_by_member).toHaveLength(2);

    // 2. Filtro memberId = Maria
    const mariaSummaryRes = await request(app)
      .get(
        `/api/v1/family/finance/summary?year=2026&month=4&referenceDate=2026-04-20&memberId=${memberB.user.id}`,
      )
      .set('Cookie', respA.cookie);
    expect(mariaSummaryRes.status).toBe(200);
    expect(mariaSummaryRes.body.data.available_cash.available_cash_cents).toBe(260000);
    expect(mariaSummaryRes.body.data.open_invoices_total_cents).toBe(0);

    // 3. Analytics unifica "Alimentação" e " alimentação " sob mesma categoria normalizada
    const analyticsRes = await request(app)
      .get('/api/v1/family/finance/analytics?mode=month&year=2026&month=4')
      .set('Cookie', respA.cookie);
    expect(analyticsRes.status).toBe(200);
    expect(analyticsRes.body.data.category_spending).toHaveLength(1);
    expect(analyticsRes.body.data.category_spending[0].total_cents).toBe(160000); // 800 + 300 + 400 + 100
    expect(analyticsRes.body.data.member_spending).toHaveLength(2);

    // 4. Despesas enriquecidas inline com member, category_name e credit_card_name
    const expensesRes = await request(app)
      .get('/api/v1/family/finance/expenses?startDate=2026-04-01&endDate=2026-04-30')
      .set('Cookie', respA.cookie);
    expect(expensesRes.status).toBe(200);
    expect(expensesRes.body.data).toHaveLength(4);
    expect(expensesRes.body.data[0].member).toBeDefined();
    expect(expensesRes.body.data[0].category_name).toBeDefined();

    // 5. Cartões da família e detalhes da fatura de João
    const cardsRes = await request(app)
      .get('/api/v1/family/credit-cards?referenceDate=2026-04-20')
      .set('Cookie', respA.cookie);
    expect(cardsRes.status).toBe(200);
    expect(cardsRes.body.data.cards).toHaveLength(2);
    expect(cardsRes.body.data.open_invoices_total_cents).toBe(60000); // 2 parcelas pendentes no cartão crédito

    const invoiceRes = await request(app)
      .get(`/api/v1/family/credit-cards/${joaoCardId}/invoices/2026-04?referenceDate=2026-04-20`)
      .set('Cookie', respA.cookie);
    expect(invoiceRes.status).toBe(200);
    expect(invoiceRes.body.data.member.username).toBe('joao_resp');
    expect(invoiceRes.body.data.invoice.total_cents).toBe(30000);
    expect(invoiceRes.body.data.expenses[0].category_name).toBe('Alimentação');

    const cardAnalyticsRes = await request(app)
      .get(`/api/v1/family/credit-cards/${joaoCardId}/analytics?mode=year&year=2026`)
      .set('Cookie', respA.cookie);
    expect(cardAnalyticsRes.status).toBe(200);
    expect(cardAnalyticsRes.body.data.member.username).toBe('joao_resp');
    expect(cardAnalyticsRes.body.data.category_spending[0].total_cents).toBe(60000);
  });

  it('consolida dashboard, evolução patrimonial com carry-forward, eventos, carteira (ticker repetido), renda fixa e proventos', async () => {
    const app = createApp();
    const resp1 = await createTestAdminAndLogin(app, { username: 'ana_resp' });
    const resp2 = await registerAndLoginUser(app, { username: 'bruno_resp' });
    const member3 = await registerAndLoginUser(app, { username: 'clara_member' });

    await request(app)
      .post('/api/v1/family')
      .set('Cookie', resp1.cookie)
      .send({ name: 'Família Patrimonial' });

    const inv2 = await request(app)
      .post('/api/v1/family/invites')
      .set('Cookie', resp1.cookie)
      .send({ identifier: 'bruno_resp', role: 'responsible' });
    await request(app)
      .post(`/api/v1/family/invites/${inv2.body.data.invite.id}/accept`)
      .set('Cookie', resp2.cookie);

    const inv3 = await request(app)
      .post('/api/v1/family/invites')
      .set('Cookie', resp1.cookie)
      .send({ identifier: 'clara_member', role: 'member' });
    await request(app)
      .post(`/api/v1/family/invites/${inv3.body.data.invite.id}/accept`)
      .set('Cookie', member3.cookie);

    // Ana: Salário 10000 em 2026-03-01, compra 10 PETR4 @ 30,00 (3000) em 2026-03-05, preço 35,00 em 2026-04-10, dividendo pago + futuro
    const anaSalaryCat = await getCategoryId(app, resp1.cookie, 'Salário', 'income');
    await request(app).post('/api/v1/finance/incomes').set('Cookie', resp1.cookie).send({
      category_id: anaSalaryCat,
      description: 'Salário Ana',
      amount_cents: 1000000,
      received_date: '2026-03-01',
    });

    const anaPetr = await request(app)
      .post('/api/v1/investments/assets')
      .set('Cookie', resp1.cookie)
      .send({ ticker: 'PETR4', name: 'Petrobras PN', asset_type: 'stock' });
    const anaPetrId = anaPetr.body.data.id as string;

    await request(app).post('/api/v1/investments/transactions').set('Cookie', resp1.cookie).send({
      asset_id: anaPetrId,
      transaction_type: 'buy',
      quantity: 10,
      unit_price_cents: 3000,
      fees_cents: 0,
      transaction_date: '2026-03-05',
      record_cash_transaction: true,
    });

    await request(app)
      .post(`/api/v1/investments/assets/${anaPetrId}/prices`)
      .set('Cookie', resp1.cookie)
      .send({ price_cents: 3500, reference_date: '2026-04-10' });

    await request(app).post('/api/v1/dividends').set('Cookie', resp1.cookie).send({
      asset_id: anaPetrId,
      event_type: 'dividend',
      amount_per_unit_cents: 100,
      quantity_reference: 10,
      com_date: '2026-04-01',
      payment_date: '2026-04-15',
      payment_status: 'paid',
    });

    await request(app).post('/api/v1/dividends').set('Cookie', resp1.cookie).send({
      asset_id: anaPetrId,
      event_type: 'jcp',
      amount_per_unit_cents: 150,
      quantity_reference: 10,
      com_date: '2026-04-18',
      payment_date: '2026-04-28',
      payment_status: 'announced',
    });

    // Bruno (também responsável): Salário 6000 em 2026-04-01, compra 20 PETR4 @ 32,00 (6400 -> sem afetar caixa) + Renda Fixa 2000 com CDI custom 10%
    const brunoSalaryCat = await getCategoryId(app, resp2.cookie, 'Salário', 'income');
    await request(app).post('/api/v1/finance/incomes').set('Cookie', resp2.cookie).send({
      category_id: brunoSalaryCat,
      description: 'Salário Bruno',
      amount_cents: 600000,
      received_date: '2026-04-01',
    });

    const brunoPetr = await request(app)
      .post('/api/v1/investments/assets')
      .set('Cookie', resp2.cookie)
      .send({ ticker: 'PETR4', name: 'Petrobras PN', asset_type: 'stock' });
    const brunoPetrId = brunoPetr.body.data.id as string;

    await request(app).post('/api/v1/investments/transactions').set('Cookie', resp2.cookie).send({
      asset_id: brunoPetrId,
      transaction_type: 'buy',
      quantity: 20,
      unit_price_cents: 3200,
      fees_cents: 0,
      transaction_date: '2026-04-05',
      record_cash_transaction: false,
    });

    await request(app)
      .post(`/api/v1/investments/assets/${brunoPetrId}/prices`)
      .set('Cookie', resp2.cookie)
      .send({ price_cents: 3500, reference_date: '2026-04-10' });

    await request(app)
      .put('/api/v1/investments/settings')
      .set('Cookie', resp2.cookie)
      .send({ cdi_annual_rate: 10 });

    const fiRes = await request(app)
      .post('/api/v1/investments/fixed-income')
      .set('Cookie', resp2.cookie)
      .send({
        name: 'CDB Bruno',
        institution: 'Banco X',
        product_type: 'cdb',
        indexer: 'cdi',
        rate_value: 100,
        principal_cents: 200000,
        application_date: '2026-04-02',
        record_cash_transaction: true,
      });
    expect(fiRes.status).toBe(201);

    // Clara (membro): despesa pendente futura (aparece em dashboard/events)
    const claraFoodCat = await getCategoryId(app, member3.cookie, 'Alimentação', 'expense');
    await request(app).post('/api/v1/finance/expenses').set('Cookie', member3.cookie).send({
      category_id: claraFoodCat,
      description: 'Boleto Escola',
      amount_cents: 50000,
      expense_date: '2026-04-25',
      due_date: '2026-04-25',
      payment_status: 'pending',
    });

    // 1. Portfolio consolidado (PETR4 unificado entre Ana e Bruno)
    const portfolioRes = await request(app)
      .get('/api/v1/family/investments/portfolio')
      .set('Cookie', resp2.cookie); // Bruno também é responsável!
    expect(portfolioRes.status).toBe(200);
    const portfolio = portfolioRes.body.data;
    expect(portfolio.summary.assets_count).toBe(1);
    expect(portfolio.positions_by_member).toHaveLength(2);
    expect(portfolio.consolidated_by_ticker).toHaveLength(1);
    expect(portfolio.consolidated_by_ticker[0].ticker).toBe('PETR4');
    expect(portfolio.consolidated_by_ticker[0].quantity).toBe(30);
    // Cost: 10*3000 + 20*3200 = 30000 + 64000 = 94000
    expect(portfolio.summary.total_cost_basis_cents).toBe(94000);
    // Market value: 30 * 3500 = 105000
    expect(portfolio.summary.total_market_value_cents).toBe(105000);
    expect(portfolio.summary.total_unrealized_pnl_cents).toBe(11000);
    expect(portfolio.consolidated_by_ticker[0].holders).toHaveLength(2);

    // 2. Renda fixa consolidada usa CDI individual de Bruno (10%)
    const fixedRes = await request(app)
      .get('/api/v1/family/investments/fixed-income?referenceDate=2026-04-20')
      .set('Cookie', resp1.cookie);
    expect(fixedRes.status).toBe(200);
    expect(fixedRes.body.data.items).toHaveLength(1);
    expect(fixedRes.body.data.items[0].member.username).toBe('bruno_resp');
    expect(fixedRes.body.data.items[0].cdi_annual_rate_used).toBe(10);
    expect(fixedRes.body.data.summary.total_principal_cents).toBe(200000);
    expect(fixedRes.body.data.summary.total_current_value_cents).toBeGreaterThan(200000);

    // 3. Proventos consolidados
    const divRes = await request(app)
      .get('/api/v1/family/dividends?year=2026&referenceDate=2026-04-20')
      .set('Cookie', resp1.cookie);
    expect(divRes.status).toBe(200);
    expect(divRes.body.data.upcoming).toHaveLength(1);
    expect(divRes.body.data.upcoming[0].member.username).toBe('ana_resp');
    expect(divRes.body.data.history).toHaveLength(1);
    expect(divRes.body.data.metrics.total_received_month_cents).toBe(1000);
    expect(divRes.body.data.metrics.projected_30_days_cents).toBe(1500);

    // 4. Dashboard summary consolidado + zero snapshots gravados em modo read-only
    const dashRes = await request(app)
      .get('/api/v1/family/dashboard/summary?referenceDate=2026-04-20')
      .set('Cookie', resp1.cookie);
    expect(dashRes.status).toBe(200);
    const dash = dashRes.body.data;
    expect(dash.members_breakdown).toHaveLength(3);
    // Cash: Ana (1000000 - 30000 = 970000) + Bruno (600000 - 200000 = 400000) + Clara (0) = 1370000
    expect(dash.patrimony.cash_balance_cents).toBe(1370000);
    expect(dash.patrimony.investment_value_cents).toBe(
      105000 + fixedRes.body.data.summary.total_current_value_cents,
    );
    expect(dash.patrimony.total_patrimony_cents).toBe(
      dash.patrimony.cash_balance_cents + dash.patrimony.investment_value_cents,
    );
    expect(await prisma.patrimonialSnapshot.count()).toBe(0);

    // 5. Dashboard events une provento futuro da Ana e despesa pendente da Clara
    const eventsRes = await request(app)
      .get('/api/v1/family/dashboard/events?days=30&referenceDate=2026-04-20')
      .set('Cookie', resp1.cookie);
    expect(eventsRes.status).toBe(200);
    expect(eventsRes.body.data.events).toHaveLength(2);
    expect(eventsRes.body.data.upcoming_expenses[0].member.username).toBe('clara_member');
    expect(eventsRes.body.data.upcoming_dividends[0].member.username).toBe('ana_resp');

    // 6. Evolução patrimonial consolidada com carry-forward
    // Em 2026-03-01 apenas Ana tem 1000000; em 2026-04-01 Bruno adiciona 600000 mantendo o patrimônio de Ana
    const evoRes = await request(app)
      .get('/api/v1/family/dashboard/evolution?period=all&referenceDate=2026-04-20')
      .set('Cookie', resp1.cookie);
    expect(evoRes.status).toBe(200);
    const evo = evoRes.body.data;
    const mar1 = evo.points.find(
      (p: { reference_date: string }) => p.reference_date === '2026-03-01',
    );
    const apr1 = evo.points.find(
      (p: { reference_date: string }) => p.reference_date === '2026-04-01',
    );
    const apr20 = evo.points.find(
      (p: { reference_date: string }) => p.reference_date === '2026-04-20',
    );
    expect(mar1.total_patrimony_cents).toBe(1000000);
    expect(apr1.total_patrimony_cents).toBe(1600000);
    expect(apr20.total_patrimony_cents).toBe(dash.patrimony.total_patrimony_cents);
    expect(evo.period_growth.total_growth_cents).toBe(
      evo.period_growth.net_contributions_cents + evo.period_growth.period_return_cents,
    );

    // 7. Filtro memberId = Ana retorna apenas patrimônio/ativos da Ana
    const anaDash = await request(app)
      .get(`/api/v1/family/dashboard/summary?referenceDate=2026-04-20&memberId=${resp1.user.id}`)
      .set('Cookie', resp2.cookie);
    expect(anaDash.status).toBe(200);
    expect(anaDash.body.data.members_breakdown).toHaveLength(1);
    expect(anaDash.body.data.patrimony.cash_balance_cents).toBe(970000);
    expect(anaDash.body.data.patrimony.investment_value_cents).toBe(35000);
  });
});
