import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import {
  closeDatabase,
  createDatabaseConnection,
  getDatabase,
  setDatabase,
} from '../../../database/connection.js';
import { runMigrations } from '../../../database/migrator.js';
import {
  createTestAdminAndLogin,
  registerAndLoginUser,
} from '../../../__tests__/helpers/auth-test-helper.js';

describe('Dashboard REST API (/api/v1/dashboard)', () => {
  beforeEach(() => {
    const db = createDatabaseConnection(':memory:');
    runMigrations(db);
    setDatabase(db);
  });

  afterEach(() => {
    closeDatabase();
  });

  it('rejeita acesso sem autenticação com 401', async () => {
    const app = createApp();
    expect((await request(app).get('/api/v1/dashboard/summary')).status).toBe(401);
    expect((await request(app).get('/api/v1/dashboard/evolution')).status).toBe(401);
    expect((await request(app).get('/api/v1/dashboard/events')).status).toBe(401);
  });

  it('retorna indicadores zerados e vazios no estado inicial sem dados', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app);

    const summaryRes = await request(app)
      .get('/api/v1/dashboard/summary?referenceDate=2026-05-10')
      .set('Cookie', admin.cookie);
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.success).toBe(true);
    expect(summaryRes.body.data.patrimony.total_patrimony_cents).toBe(0);
    expect(summaryRes.body.data.patrimony.cash_balance_cents).toBe(0);
    expect(summaryRes.body.data.patrimony.investment_value_cents).toBe(0);
    expect(summaryRes.body.data.allocation).toEqual([]);
    expect(summaryRes.body.data.top_assets).toEqual([]);

    const evolutionRes = await request(app)
      .get('/api/v1/dashboard/evolution?period=6m&referenceDate=2026-05-10')
      .set('Cookie', admin.cookie);
    expect(evolutionRes.status).toBe(200);
    expect(evolutionRes.body.data.period).toBe('6m');
    expect(evolutionRes.body.data.points).toHaveLength(1);
    expect(evolutionRes.body.data.points[0].total_patrimony_cents).toBe(0);

    const eventsRes = await request(app)
      .get('/api/v1/dashboard/events?referenceDate=2026-05-10')
      .set('Cookie', admin.cookie);
    expect(eventsRes.status).toBe(200);
    expect(eventsRes.body.data.events).toEqual([]);
  });

  it('consolida patrimônio entre finanças, investimentos e dividendos sem duplicidade e isola por usuário', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app);
    const userB = await registerAndLoginUser(app);

    // 1. Cria categorias de receita e despesa
    const incCatRes = await request(app)
      .post('/api/v1/finance/categories')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Salário Extra',
        category_type: 'income',
      });
    const expCatRes = await request(app)
      .post('/api/v1/finance/categories')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Moradia Extra',
        category_type: 'expense',
      });
    const incomeCategoryId = incCatRes.body.data.id as string;
    const expenseCategoryId = expCatRes.body.data.id as string;

    // 2. Receita de R$ 10.000,00 (1_000_000 cents)
    await request(app)
      .post('/api/v1/finance/incomes')
      .set('Cookie', admin.cookie)
      .send({
        category_id: incomeCategoryId,
        description: 'Salário Maio',
        amount_cents: 1_000_000,
        received_date: '2026-05-05',
      });

    // 3. Despesa paga de R$ 2.000,00 e pendente de R$ 500,00 para daqui a 10 dias
    await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', admin.cookie)
      .send({
        category_id: expenseCategoryId,
        description: 'Aluguel',
        amount_cents: 200_000,
        expense_date: '2026-05-06',
        payment_status: 'paid',
      });
    await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', admin.cookie)
      .send({
        category_id: expenseCategoryId,
        description: 'Energia Elétrica',
        amount_cents: 50_000,
        expense_date: '2026-05-10',
        due_date: '2026-05-20',
        payment_status: 'pending',
      });

    // Saldo em caixa até aqui: 10.000 - 2.000 = 8.000 (800_000 cents)

    // 4. Ativo PETR4 + compra de 100 ações a R$ 30,00 (300_000 cents) debitando do caixa
    const assetRes = await request(app)
      .post('/api/v1/investments/assets')
      .set('Cookie', admin.cookie)
      .send({
        ticker: 'PETR4',
        name: 'Petrobras PN',
        asset_type: 'stock',
      });
    const assetId = assetRes.body.data.id as string;

    await request(app)
      .post('/api/v1/investments/transactions')
      .set('Cookie', admin.cookie)
      .send({
        asset_id: assetId,
        transaction_type: 'buy',
        quantity: 100,
        unit_price_cents: 3_000,
        fees_cents: 0,
        transaction_date: '2026-05-07',
        record_cash_transaction: true,
      });

    // Atualiza cotação para R$ 35,00 -> carteira vale R$ 3.500,00 (350_000 cents), lucro não realizado = R$ 500,00
    await request(app)
      .post(`/api/v1/investments/assets/${assetId}/prices`)
      .set('Cookie', admin.cookie)
      .send({
        price_cents: 3_500,
        reference_date: '2026-05-10',
      });

    // Saldo em caixa agora: 8.000 - 3.000 = 5.000 (500_000 cents)
    // Patrimônio total = 5.000 + 3.500 = 8.500 (850_000 cents) -> transferência não duplicou!

    // 5. Provento previsto para 2026-05-25: R$ 1,00 por ação = R$ 100,00 (10_000 cents)
    await request(app)
      .post('/api/v1/dividends')
      .set('Cookie', admin.cookie)
      .send({
        asset_id: assetId,
        event_type: 'dividend',
        amount_per_unit_cents: 100,
        com_date: '2026-05-08',
        payment_date: '2026-05-25',
        payment_status: 'announced',
      });

    const summaryRes = await request(app)
      .get('/api/v1/dashboard/summary?referenceDate=2026-05-10')
      .set('Cookie', admin.cookie);
    expect(summaryRes.status).toBe(200);
    const summary = summaryRes.body.data;

    expect(summary.patrimony.cash_balance_cents).toBe(500_000);
    expect(summary.patrimony.investment_value_cents).toBe(350_000);
    expect(summary.patrimony.total_patrimony_cents).toBe(850_000);
    expect(summary.patrimony.total_invested_cents).toBe(300_000);
    expect(summary.patrimony.unrealized_pnl_cents).toBe(50_000);

    expect(summary.monthly_operational.total_incomes_cents).toBe(1_000_000);
    expect(summary.monthly_operational.total_expenses_paid_cents).toBe(200_000);
    expect(summary.monthly_operational.total_expenses_pending_cents).toBe(50_000);
    expect(summary.monthly_operational.monthly_balance_cents).toBe(800_000);

    expect(summary.dividends.projected_30_days_cents).toBe(10_000);
    expect(summary.allocation).toHaveLength(2);
    expect(summary.top_assets).toHaveLength(1);
    expect(summary.top_assets[0].ticker).toBe('PETR4');

    // Verifica eventos futuros em 30 dias
    const eventsRes = await request(app)
      .get('/api/v1/dashboard/events?referenceDate=2026-05-10')
      .set('Cookie', admin.cookie);
    expect(eventsRes.status).toBe(200);
    expect(eventsRes.body.data.events).toHaveLength(2);
    expect(eventsRes.body.data.events[0].kind).toBe('expense');
    expect(eventsRes.body.data.events[0].days_remaining).toBe(10);
    expect(eventsRes.body.data.events[1].kind).toBe('dividend');
    expect(eventsRes.body.data.events[1].days_remaining).toBe(15);

    // Verifica evolução com filtro current_year
    const evolutionRes = await request(app)
      .get('/api/v1/dashboard/evolution?period=current_year&referenceDate=2026-05-10')
      .set('Cookie', admin.cookie);
    expect(evolutionRes.status).toBe(200);
    expect(evolutionRes.body.data.start_date).toBe('2026-01-01');
    expect(evolutionRes.body.data.points.length).toBeGreaterThanOrEqual(1);
    const lastPoint = evolutionRes.body.data.points[evolutionRes.body.data.points.length - 1];
    expect(lastPoint.total_patrimony_cents).toBe(850_000);

    // Usuário B na mesma data tem dashboard zerado e snapshot independente no mesmo reference_date
    const summaryB = await request(app)
      .get('/api/v1/dashboard/summary?referenceDate=2026-05-10')
      .set('Cookie', userB.cookie);
    expect(summaryB.status).toBe(200);
    expect(summaryB.body.data.patrimony.total_patrimony_cents).toBe(0);
    expect(summaryB.body.data.allocation).toEqual([]);
    expect(summaryB.body.data.top_assets).toEqual([]);

    const evolutionB = await request(app)
      .get('/api/v1/dashboard/evolution?period=current_year&referenceDate=2026-05-10')
      .set('Cookie', userB.cookie);
    expect(evolutionB.status).toBe(200);
    expect(evolutionB.body.data.points).toHaveLength(1);
    expect(evolutionB.body.data.points[0].total_patrimony_cents).toBe(0);

    const eventsB = await request(app)
      .get('/api/v1/dashboard/events?referenceDate=2026-05-10')
      .set('Cookie', userB.cookie);
    expect(eventsB.status).toBe(200);
    expect(eventsB.body.data.events).toEqual([]);

    // Dois snapshots independentes para a mesma data no banco (um por usuário)
    const snapshotsCount = (
      getDatabase()
        .prepare('SELECT COUNT(*) AS cnt FROM patrimonial_snapshots WHERE reference_date = ?')
        .get('2026-05-10') as { cnt: number }
    ).cnt;
    expect(snapshotsCount).toBe(2);
  });
});
