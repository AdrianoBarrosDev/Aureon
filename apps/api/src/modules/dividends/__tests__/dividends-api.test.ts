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
    const assetRes = await request(app).post('/api/v1/investments/assets').send({
      ticker: 'MXRF11',
      name: 'Maxi Renda FII',
      asset_type: 'fii',
    });
    const assetId = assetRes.body.data.id as string;

    await request(app).post('/api/v1/investments/transactions').send({
      asset_id: assetId,
      transaction_type: 'buy',
      quantity: 100,
      unit_price_cents: 1000,
      fees_cents: 0,
      transaction_date: '2026-02-10',
      record_cash_transaction: false,
    });

    // Compra após a data-com 2026-02-28 não deve entrar na elegibilidade
    await request(app).post('/api/v1/investments/transactions').send({
      asset_id: assetId,
      transaction_type: 'buy',
      quantity: 50,
      unit_price_cents: 1010,
      fees_cents: 0,
      transaction_date: '2026-03-05',
      record_cash_transaction: false,
    });

    return { app, assetId };
  }

  it('calcula elegibilidade na data-com, não afeta caixa enquanto previsto e credita atomicamente ao marcar como pago', async () => {
    const { app, assetId } = await seedAssetWithPosition();

    // Cria provento omitindo quantity_reference -> deve usar 100 cotas da data-com 2026-02-28
    const createRes = await request(app).post('/api/v1/dividends').send({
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
    const upcomingRes = await request(app).get('/api/v1/dividends/upcoming?currentDate=2026-03-01&year=2026');
    expect(upcomingRes.status).toBe(200);
    expect(upcomingRes.body.data.dividends).toHaveLength(1);
    expect(upcomingRes.body.data.metrics.total_projected_cents).toBe(1000);
    expect(upcomingRes.body.data.metrics.total_received_year_cents).toBe(0);

    // Marca como pago
    const payRes = await request(app).patch(`/api/v1/dividends/${dividendId}/status`).send({
      payment_status: 'paid',
      payment_date: '2026-03-14',
    });
    expect(payRes.status).toBe(200);
    expect(payRes.body.data.payment_status).toBe('paid');

    // Chamada repetida não deve duplicar cash_transaction
    const payAgainRes = await request(app).patch(`/api/v1/dividends/${dividendId}/status`).send({
      payment_status: 'paid',
    });
    expect(payAgainRes.status).toBe(200);

    const cashAfter = db
      .prepare("SELECT * FROM cash_transactions WHERE reference_type = 'dividend' AND reference_id = ?")
      .all(dividendId) as Array<{ transaction_type: string; amount_cents: number }>;
    expect(cashAfter).toHaveLength(1);
    expect(cashAfter[0]).toMatchObject({
      transaction_type: 'inflow',
      amount_cents: 1000,
    });

    // History deve retornar o provento pago
    const historyRes = await request(app).get('/api/v1/dividends/history?year=2026');
    expect(historyRes.status).toBe(200);
    expect(historyRes.body.data.dividends).toHaveLength(1);
    expect(historyRes.body.data.metrics.total_received_year_cents).toBe(1000);

    // Exclusão deve remover também o crédito em cash_transactions
    const deleteRes = await request(app).delete(`/api/v1/dividends/${dividendId}`);
    expect(deleteRes.status).toBe(200);

    const cashDeleted = db
      .prepare("SELECT * FROM cash_transactions WHERE reference_type = 'dividend' AND reference_id = ?")
      .all(dividendId);
    expect(cashDeleted).toHaveLength(0);
  });

  it('rejeita cadastro automático quando não há posição elegível na data-com', async () => {
    const { app, assetId } = await seedAssetWithPosition();

    const res = await request(app).post('/api/v1/dividends').send({
      asset_id: assetId,
      event_type: 'fii_yield',
      amount_per_unit_cents: 10,
      com_date: '2026-01-31',
      payment_date: '2026-02-14',
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('NO_ELIGIBLE_POSITION');
  });
});
