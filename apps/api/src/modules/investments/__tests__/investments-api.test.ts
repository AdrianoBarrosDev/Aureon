import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import {
  closeDatabase,
  createDatabaseConnection,
  setDatabase,
} from '../../../database/connection.js';
import { runMigrations } from '../../../database/migrator.js';
import {
  createTestAdminAndLogin,
  registerAndLoginUser,
} from '../../../__tests__/helpers/auth-test-helper.js';

describe('Investments REST API (/api/v1/investments)', () => {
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
    expect((await request(app).get('/api/v1/investments/assets')).status).toBe(401);
    expect((await request(app).get('/api/v1/investments/portfolio')).status).toBe(401);
    expect((await request(app).get('/api/v1/investments/fixed-income')).status).toBe(401);
  });

  it('cria, lista, atualiza e exclui ativo normalizando ticker em caixa alta', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app);

    const createRes = await request(app)
      .post('/api/v1/investments/assets')
      .set('Cookie', admin.cookie)
      .send({
        ticker: 'petr4',
        name: 'Petrobras PN',
        asset_type: 'stock',
        description: 'Ação preferencial Petrobras',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);
    expect(createRes.body.data.ticker).toBe('PETR4');
    const assetId = createRes.body.data.id;

    // Duplicate ticker -> 409
    const dupRes = await request(app)
      .post('/api/v1/investments/assets')
      .set('Cookie', admin.cookie)
      .send({
        ticker: 'PETR4',
        name: 'Duplicado',
        asset_type: 'stock',
      });
    expect(dupRes.status).toBe(409);
    expect(dupRes.body.error.code).toBe('TICKER_ALREADY_EXISTS');

    // Update
    const updateRes = await request(app)
      .put(`/api/v1/investments/assets/${assetId}`)
      .set('Cookie', admin.cookie)
      .send({
        name: 'Petrobras PN N2',
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.name).toBe('Petrobras PN N2');

    // List
    const listRes = await request(app).get('/api/v1/investments/assets').set('Cookie', admin.cookie);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);

    // Delete
    const delRes = await request(app)
      .delete(`/api/v1/investments/assets/${assetId}`)
      .set('Cookie', admin.cookie);
    expect(delRes.status).toBe(200);
    expect(delRes.body.data).toEqual({ deleted: true });
  });

  it('impede exclusão de ativo com operações registradas (ON DELETE RESTRICT -> 409)', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app);

    const assetRes = await request(app)
      .post('/api/v1/investments/assets')
      .set('Cookie', admin.cookie)
      .send({
        ticker: 'VALE3',
        name: 'Vale ON',
        asset_type: 'stock',
      });
    const assetId = assetRes.body.data.id;

    const txRes = await request(app)
      .post('/api/v1/investments/transactions')
      .set('Cookie', admin.cookie)
      .send({
        asset_id: assetId,
        transaction_type: 'buy',
        quantity: 10,
        unit_price_cents: 6000,
        fees_cents: 0,
        transaction_date: '2026-02-10',
      });
    expect(txRes.status).toBe(201);

    const delRes = await request(app)
      .delete(`/api/v1/investments/assets/${assetId}`)
      .set('Cookie', admin.cookie);
    expect(delRes.status).toBe(409);
    expect(delRes.body.error.code).toBe('ASSET_HAS_TRANSACTIONS');
  });

  it('registra compras e vendas, bloqueia venda a descoberto e reflete cotações no portfolio', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app);

    const assetRes = await request(app)
      .post('/api/v1/investments/assets')
      .set('Cookie', admin.cookie)
      .send({
        ticker: 'ITUB4',
        name: 'Itaú Unibanco PN',
        asset_type: 'stock',
      });
    const assetId = assetRes.body.data.id;

    // Compra: 100 x R$ 30,00 (3000) + R$ 10,00 (1000) taxa => custo 301000, PM 3010
    const buyRes = await request(app)
      .post('/api/v1/investments/transactions')
      .set('Cookie', admin.cookie)
      .send({
        asset_id: assetId,
        transaction_type: 'buy',
        quantity: 100,
        unit_price_cents: 3000,
        fees_cents: 1000,
        transaction_date: '2026-01-10',
        record_cash_transaction: true,
      });
    expect(buyRes.status).toBe(201);
    expect(buyRes.body.data.position.quantity).toBe(100);
    expect(buyRes.body.data.position.average_price_cents).toBe(3010);

    // Verifica reflexo no cash_transactions
    const cashRes = await request(app)
      .get('/api/v1/finance/transactions')
      .set('Cookie', admin.cookie);
    expect(cashRes.status).toBe(200);
    expect(cashRes.body.data).toHaveLength(1);
    expect(cashRes.body.data[0].transaction_type).toBe('investment_deposit');
    expect(cashRes.body.data[0].amount_cents).toBe(301000);

    // Tentativa de venda a descoberto (150 > 100) -> 422 INSUFFICIENT_POSITION
    const shortSellRes = await request(app)
      .post('/api/v1/investments/transactions')
      .set('Cookie', admin.cookie)
      .send({
        asset_id: assetId,
        transaction_type: 'sell',
        quantity: 150,
        unit_price_cents: 3500,
        fees_cents: 0,
        transaction_date: '2026-01-15',
      });
    expect(shortSellRes.status).toBe(422);
    expect(shortSellRes.body.error.code).toBe('INSUFFICIENT_POSITION');

    // Venda parcial válida: 40 x R$ 35,00 (3500), taxa 0
    // Realized PnL = 40 * (3500 - 3010) = 19600
    const sellRes = await request(app)
      .post('/api/v1/investments/transactions')
      .set('Cookie', admin.cookie)
      .send({
        asset_id: assetId,
        transaction_type: 'sell',
        quantity: 40,
        unit_price_cents: 3500,
        fees_cents: 0,
        transaction_date: '2026-01-20',
        record_cash_transaction: true,
      });
    expect(sellRes.status).toBe(201);
    expect(sellRes.body.data.position.quantity).toBe(60);
    expect(sellRes.body.data.position.average_price_cents).toBe(3010);
    expect(sellRes.body.data.position.realized_pnl_cents).toBe(19600);

    // Atualiza cotação manual (upsert na mesma data)
    await request(app)
      .post(`/api/v1/investments/assets/${assetId}/prices`)
      .set('Cookie', admin.cookie)
      .send({
        price_cents: 3400,
        reference_date: '2026-02-01',
      });
    const upsertPriceRes = await request(app)
      .post(`/api/v1/investments/assets/${assetId}/prices`)
      .set('Cookie', admin.cookie)
      .send({
        price_cents: 3600,
        reference_date: '2026-02-01',
      });
    expect(upsertPriceRes.status).toBe(201);
    expect(upsertPriceRes.body.data.price_cents).toBe(3600);

    const historyRes = await request(app)
      .get(`/api/v1/investments/assets/${assetId}/prices`)
      .set('Cookie', admin.cookie);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data).toHaveLength(1);

    // Verifica portfolio consolidado
    const portfolioRes = await request(app)
      .get('/api/v1/investments/portfolio')
      .set('Cookie', admin.cookie);
    expect(portfolioRes.status).toBe(200);
    const { summary, positions } = portfolioRes.body.data;
    expect(positions).toHaveLength(1);
    // 60 * 3600 = 216000; custo = 60 * 3010 = 180600; unrealized = 35400
    expect(summary.total_market_value_cents).toBe(216000);
    expect(summary.total_cost_basis_cents).toBe(180600);
    expect(summary.total_unrealized_pnl_cents).toBe(35400);
    expect(summary.total_realized_pnl_cents).toBe(19600);
    expect(summary.total_pnl_cents).toBe(55000);
    expect(positions[0].allocation_percent).toBe(100);

    // Exclui venda e verifica recálculo automático da posição e remoção do cash_transaction
    const sellId = sellRes.body.data.transaction.id;
    const delTxRes = await request(app)
      .delete(`/api/v1/investments/transactions/${sellId}`)
      .set('Cookie', admin.cookie);
    expect(delTxRes.status).toBe(200);
    expect(delTxRes.body.data.position.quantity).toBe(100);
    expect(delTxRes.body.data.position.realized_pnl_cents).toBe(0);

    const cashAfterDel = await request(app)
      .get('/api/v1/finance/transactions')
      .set('Cookie', admin.cookie);
    expect(cashAfterDel.body.data).toHaveLength(1);
  });

  it('isola ativos (mesmo ticker), cotações, transações, renda fixa e taxa CDI entre usuários', async () => {
    const app = createApp();
    const userA = await createTestAdminAndLogin(app);
    const userB = await registerAndLoginUser(app);

    // Usuário A e Usuário B podem cadastrar o mesmo ticker PETR4 sem colisão
    const assetARes = await request(app)
      .post('/api/v1/investments/assets')
      .set('Cookie', userA.cookie)
      .send({ ticker: 'PETR4', name: 'Petrobras A', asset_type: 'stock' });
    expect(assetARes.status).toBe(201);
    const assetAId = assetARes.body.data.id as string;

    const assetBRes = await request(app)
      .post('/api/v1/investments/assets')
      .set('Cookie', userB.cookie)
      .send({ ticker: 'PETR4', name: 'Petrobras B', asset_type: 'stock' });
    expect(assetBRes.status).toBe(201);
    const assetBId = assetBRes.body.data.id as string;
    expect(assetBId).not.toBe(assetAId);

    const txARes = await request(app)
      .post('/api/v1/investments/transactions')
      .set('Cookie', userA.cookie)
      .send({
        asset_id: assetAId,
        transaction_type: 'buy',
        quantity: 50,
        unit_price_cents: 3000,
        transaction_date: '2026-03-01',
      });
    expect(txARes.status).toBe(201);
    const txAId = txARes.body.data.transaction.id as string;

    // Usuário B não vê e não pode manipular ativo, cotação ou transação de A
    expect(
      (await request(app).get(`/api/v1/investments/assets/${assetAId}`).set('Cookie', userB.cookie))
        .status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .put(`/api/v1/investments/assets/${assetAId}`)
          .set('Cookie', userB.cookie)
          .send({ name: 'Hack' })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .post(`/api/v1/investments/assets/${assetAId}/prices`)
          .set('Cookie', userB.cookie)
          .send({ price_cents: 9999, reference_date: '2026-03-02' })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .get(`/api/v1/investments/assets/${assetAId}/prices`)
          .set('Cookie', userB.cookie)
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .patch(`/api/v1/investments/transactions/${txAId}`)
          .set('Cookie', userB.cookie)
          .send({ notes: 'hack' })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .delete(`/api/v1/investments/transactions/${txAId}`)
          .set('Cookie', userB.cookie)
      ).status,
    ).toBe(404);

    // Portfolio de B continua vazio
    const portfolioB = await request(app)
      .get('/api/v1/investments/portfolio')
      .set('Cookie', userB.cookie);
    expect(portfolioB.status).toBe(200);
    expect(portfolioB.body.data.positions).toHaveLength(0);

    // Renda fixa e taxa CDI são isoladas por usuário
    const fiARes = await request(app)
      .post('/api/v1/investments/fixed-income')
      .set('Cookie', userA.cookie)
      .send({
        name: 'CDB Banco A',
        product_type: 'cdb',
        indexer: 'cdi',
        rate_value: 110,
        principal_cents: 100000,
        application_date: '2026-01-10',
      });
    expect(fiARes.status).toBe(201);
    const fiAId = fiARes.body.data.id as string;

    await request(app)
      .put('/api/v1/investments/settings')
      .set('Cookie', userA.cookie)
      .send({ cdi_annual_rate: 12.5 });

    const settingsB = await request(app)
      .get('/api/v1/investments/settings')
      .set('Cookie', userB.cookie);
    expect(settingsB.status).toBe(200);
    expect(settingsB.body.data.cdi_annual_rate).toBe(14.15);

    const fiListB = await request(app)
      .get('/api/v1/investments/fixed-income')
      .set('Cookie', userB.cookie);
    expect(fiListB.status).toBe(200);
    expect(fiListB.body.data.items).toHaveLength(0);

    expect(
      (
        await request(app)
          .post(`/api/v1/investments/fixed-income/${fiAId}/redeem`)
          .set('Cookie', userB.cookie)
          .send({ yield_cents: 100 })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .delete(`/api/v1/investments/fixed-income/${fiAId}`)
          .set('Cookie', userB.cookie)
      ).status,
    ).toBe(404);
  });
});
