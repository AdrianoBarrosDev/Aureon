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

describe('Dividends REST API (/api/v1/dividends)', () => {
  beforeEach(() => {
    const db = createDatabaseConnection(':memory:');
    runMigrations(db);
    setDatabase(db);
  });

  afterEach(() => {
    closeDatabase();
  });

  async function seedAssetWithPosition() {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app);

    const assetRes = await request(app)
      .post('/api/v1/investments/assets')
      .set('Cookie', admin.cookie)
      .send({
        ticker: 'MXRF11',
        name: 'Maxi Renda FII',
        asset_type: 'fii',
      });
    const assetId = assetRes.body.data.id as string;

    await request(app)
      .post('/api/v1/investments/transactions')
      .set('Cookie', admin.cookie)
      .send({
        asset_id: assetId,
        transaction_type: 'buy',
        quantity: 100,
        unit_price_cents: 1000,
        fees_cents: 0,
        transaction_date: '2026-02-10',
        record_cash_transaction: false,
      });

    // Compra após a data-com 2026-02-28 não deve entrar na elegibilidade
    await request(app)
      .post('/api/v1/investments/transactions')
      .set('Cookie', admin.cookie)
      .send({
        asset_id: assetId,
        transaction_type: 'buy',
        quantity: 50,
        unit_price_cents: 1010,
        fees_cents: 0,
        transaction_date: '2026-03-05',
        record_cash_transaction: false,
      });

    return { app, admin, assetId };
  }

  it('rejeita acesso sem autenticação com 401', async () => {
    const app = createApp();
    expect((await request(app).get('/api/v1/dividends')).status).toBe(401);
    expect((await request(app).get('/api/v1/dividends/upcoming')).status).toBe(401);
  });

  it('calcula elegibilidade na data-com, não afeta caixa enquanto previsto e credita atomicamente ao marcar como pago', async () => {
    const { app, admin, assetId } = await seedAssetWithPosition();

    // Cria provento omitindo quantity_reference -> deve usar 100 cotas da data-com 2026-02-28
    const createRes = await request(app)
      .post('/api/v1/dividends')
      .set('Cookie', admin.cookie)
      .send({
        asset_id: assetId,
        event_type: 'fii_yield',
        amount_per_unit_cents: 10, // R$ 0,10 por cota
        com_date: '2026-02-28',
        payment_date: '2026-03-14',
        payment_status: 'announced',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.data.quantity_reference).toBe(100);
    expect(createRes.body.data.total_amount_cents).toBe(1000); // R$ 10,00
    expect(createRes.body.data.payment_status).toBe('announced');
    const dividendId = createRes.body.data.id as string;

    // Enquanto announced, não deve existir cash_transaction
    const db = getDatabase();
    const cashBefore = db
      .prepare("SELECT * FROM cash_transactions WHERE reference_type = 'dividend' AND reference_id = ?")
      .all(dividendId);
    expect(cashBefore).toHaveLength(0);

    // Upcoming deve listar o provento e computar como previsto
    const upcomingRes = await request(app)
      .get('/api/v1/dividends/upcoming?currentDate=2026-03-01&year=2026')
      .set('Cookie', admin.cookie);
    expect(upcomingRes.status).toBe(200);
    expect(upcomingRes.body.data.dividends).toHaveLength(1);
    expect(upcomingRes.body.data.metrics.total_projected_cents).toBe(1000);
    expect(upcomingRes.body.data.metrics.total_received_year_cents).toBe(0);

    // Marca como pago
    const payRes = await request(app)
      .patch(`/api/v1/dividends/${dividendId}/status`)
      .set('Cookie', admin.cookie)
      .send({
        payment_status: 'paid',
        payment_date: '2026-03-14',
      });
    expect(payRes.status).toBe(200);
    expect(payRes.body.data.payment_status).toBe('paid');

    // Chamada repetida não deve duplicar cash_transaction
    const payAgainRes = await request(app)
      .patch(`/api/v1/dividends/${dividendId}/status`)
      .set('Cookie', admin.cookie)
      .send({
        payment_status: 'paid',
      });
    expect(payAgainRes.status).toBe(200);

    const cashAfter = db
      .prepare("SELECT * FROM cash_transactions WHERE reference_type = 'dividend' AND reference_id = ?")
      .all(dividendId) as Array<{ transaction_type: string; amount_cents: number; user_id: string }>;
    expect(cashAfter).toHaveLength(1);
    expect(cashAfter[0]).toMatchObject({
      transaction_type: 'inflow',
      amount_cents: 1000,
      user_id: admin.user.id,
    });

    // History deve retornar o provento pago
    const historyRes = await request(app)
      .get('/api/v1/dividends/history?year=2026')
      .set('Cookie', admin.cookie);
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data.dividends).toHaveLength(1);
    expect(historyRes.body.data.metrics.total_received_year_cents).toBe(1000);

    // Exclusão deve remover também o crédito em cash_transactions
    const deleteRes = await request(app)
      .delete(`/api/v1/dividends/${dividendId}`)
      .set('Cookie', admin.cookie);
    expect(deleteRes.status).toBe(200);

    const cashDeleted = db
      .prepare("SELECT * FROM cash_transactions WHERE reference_type = 'dividend' AND reference_id = ?")
      .all(dividendId);
    expect(cashDeleted).toHaveLength(0);
  });

  it('rejeita cadastro automático quando não há posição elegível na data-com', async () => {
    const { app, admin, assetId } = await seedAssetWithPosition();

    const res = await request(app)
      .post('/api/v1/dividends')
      .set('Cookie', admin.cookie)
      .send({
        asset_id: assetId,
        event_type: 'fii_yield',
        amount_per_unit_cents: 10,
        com_date: '2026-01-31',
        payment_date: '2026-02-14',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('NO_ELIGIBLE_POSITION');
  });

  it('isola proventos e impede uso de ativo de outro usuário', async () => {
    const { app, admin, assetId } = await seedAssetWithPosition();
    const userB = await registerAndLoginUser(app);

    const createRes = await request(app)
      .post('/api/v1/dividends')
      .set('Cookie', admin.cookie)
      .send({
        asset_id: assetId,
        event_type: 'fii_yield',
        amount_per_unit_cents: 15,
        com_date: '2026-02-28',
        payment_date: '2026-03-14',
        payment_status: 'paid',
      });
    expect(createRes.status).toBe(201);
    const dividendId = createRes.body.data.id as string;

    // Usuário B não lista nem acessa provento de A
    const listB = await request(app).get('/api/v1/dividends').set('Cookie', userB.cookie);
    expect(listB.status).toBe(200);
    expect(listB.body.data).toHaveLength(0);

    expect(
      (await request(app).get(`/api/v1/dividends/${dividendId}`).set('Cookie', userB.cookie))
        .status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .put(`/api/v1/dividends/${dividendId}`)
          .set('Cookie', userB.cookie)
          .send({ notes: 'hack' })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(app)
          .patch(`/api/v1/dividends/${dividendId}/status`)
          .set('Cookie', userB.cookie)
          .send({ payment_status: 'announced' })
      ).status,
    ).toBe(404);
    expect(
      (await request(app).delete(`/api/v1/dividends/${dividendId}`).set('Cookie', userB.cookie))
        .status,
    ).toBe(404);

    // Usuário B não consegue criar provento referenciando ativo de A
    const crossAssetRes = await request(app)
      .post('/api/v1/dividends')
      .set('Cookie', userB.cookie)
      .send({
        asset_id: assetId,
        event_type: 'fii_yield',
        amount_per_unit_cents: 10,
        quantity_reference: 10,
        com_date: '2026-02-28',
        payment_date: '2026-03-14',
      });
    expect(crossAssetRes.status).toBe(404);
  });
});
