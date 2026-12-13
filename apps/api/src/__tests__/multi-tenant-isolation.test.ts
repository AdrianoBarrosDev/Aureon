import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../app.js';
import { closeDatabase, createDatabaseConnection, setDatabase } from '../database/connection.js';
import { runMigrations } from '../database/migrator.js';
import {
  authRateLimiter,
  generalRateLimiter,
  sensitiveRateLimiter,
} from '../middlewares/rate-limiter.js';
import { createTestAdminAndLogin, registerAndLoginUser } from './helpers/auth-test-helper.js';

describe('Multi-Tenant Isolation & Authorization Boundaries', () => {
  beforeEach(() => {
    generalRateLimiter.reset();
    authRateLimiter.reset();
    sensitiveRateLimiter.reset();

    const db = createDatabaseConnection(':memory:');
    runMigrations(db);
    setDatabase(db);
  });

  afterEach(() => {
    closeDatabase();
  });

  it('isola completamente dados entre Usuário A (admin) e Usuário B (member), retornando 404 em acessos cruzados e 403 em rotas admin', async () => {
    const app = createApp();

    // Create User A (admin) and User B (member via /register)
    const userAPassword = 'AdminSecret1';
    const userBPassword = 'MemberSecret1';

    const userA = await createTestAdminAndLogin(app, {
      name: 'Usuário A',
      username: 'admin_a',
      email: 'admin_a@aureon.test',
      password: userAPassword,
    });
    expect(userA.user.role).toBe('admin');

    const userB = await registerAndLoginUser(app, {
      name: 'Usuário B',
      username: 'member_b',
      email: 'member_b@aureon.test',
      password: userBPassword,
    });
    expect(userB.user.role).toBe('member');

    // --- Seed equivalent data for User A ---
    const catARes = await request(app)
      .post('/api/v1/finance/categories')
      .set('Cookie', userA.cookie)
      .send({ name: 'Categoria Exclusiva A', category_type: 'expense' });
    expect(catARes.status).toBe(201);
    const catAId = catARes.body.data.id as string;

    const incCatARes = await request(app)
      .post('/api/v1/finance/categories')
      .set('Cookie', userA.cookie)
      .send({ name: 'Receita Exclusiva A', category_type: 'income' });
    expect(incCatARes.status).toBe(201);
    const incCatAId = incCatARes.body.data.id as string;

    const incomeARes = await request(app)
      .post('/api/v1/finance/incomes')
      .set('Cookie', userA.cookie)
      .send({
        category_id: incCatAId,
        description: 'Salário A',
        amount_cents: 800000,
        received_date: '2026-05-05',
      });
    expect(incomeARes.status).toBe(201);
    const incomeAId = incomeARes.body.data.id as string;

    const cardARes = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', userA.cookie)
      .send({
        name: 'Cartão A',
        brand: 'visa',
        last_four: '1111',
        limit_cents: 1000000,
        closing_day: 10,
        due_day: 20,
      });
    expect(cardARes.status).toBe(201);
    const cardAId = cardARes.body.data.id as string;

    const expenseARes = await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', userA.cookie)
      .send({
        category_id: catAId,
        description: 'Compra Cartão A',
        amount_cents: 150000,
        expense_date: '2026-05-06',
        payment_status: 'pending',
        credit_card_id: cardAId,
      });
    expect(expenseARes.status).toBe(201);
    const expenseAId = expenseARes.body.data.id as string;

    const assetARes = await request(app)
      .post('/api/v1/investments/assets')
      .set('Cookie', userA.cookie)
      .send({
        ticker: 'PETR4',
        name: 'Petrobras PN',
        asset_type: 'stock',
      });
    expect(assetARes.status).toBe(201);
    const assetAId = assetARes.body.data.id as string;

    const quoteARes = await request(app)
      .post(`/api/v1/investments/assets/${assetAId}/prices`)
      .set('Cookie', userA.cookie)
      .send({
        price_cents: 3800,
        reference_date: '2026-05-10',
        source: 'manual',
      });
    expect(quoteARes.status).toBe(201);

    const invTxARes = await request(app)
      .post('/api/v1/investments/transactions')
      .set('Cookie', userA.cookie)
      .send({
        asset_id: assetAId,
        transaction_type: 'buy',
        quantity: 100,
        unit_price_cents: 3500,
        fees_cents: 0,
        transaction_date: '2026-05-07',
      });
    expect(invTxARes.status).toBe(201);
    const invTxAId = invTxARes.body.data.id as string;

    const fixedIncomeARes = await request(app)
      .post('/api/v1/investments/fixed-income')
      .set('Cookie', userA.cookie)
      .send({
        name: 'Tesouro Selic A',
        product_type: 'tesouro',
        indexer: 'selic',
        rate_value: 100,
        principal_cents: 200000,
        application_date: '2026-05-01',
      });
    expect(fixedIncomeARes.status).toBe(201);
    const fixedIncomeAId = fixedIncomeARes.body.data.id as string;

    const dividendARes = await request(app)
      .post('/api/v1/dividends')
      .set('Cookie', userA.cookie)
      .send({
        asset_id: assetAId,
        event_type: 'dividend',
        amount_per_unit_cents: 120,
        quantity_reference: 100,
        com_date: '2026-05-08',
        payment_date: '2026-05-20',
        payment_status: 'announced',
      });
    expect(dividendARes.status).toBe(201);
    const dividendAId = dividendARes.body.data.id as string;

    // Trigger snapshot generation for User A
    const dashARes = await request(app).get('/api/v1/dashboard/summary').set('Cookie', userA.cookie);
    expect(dashARes.status).toBe(200);
    const evoARes = await request(app).get('/api/v1/dashboard/evolution').set('Cookie', userA.cookie);
    expect(evoARes.status).toBe(200);

    // --- Seed equivalent data for User B (same PETR4 ticker and same snapshot reference date) ---
    const assetBRes = await request(app)
      .post('/api/v1/investments/assets')
      .set('Cookie', userB.cookie)
      .send({
        ticker: 'PETR4',
        name: 'Petrobras User B',
        asset_type: 'stock',
      });
    expect(assetBRes.status).toBe(201);
    expect(assetBRes.body.data.id).not.toBe(assetAId);

    const invTxBRes = await request(app)
      .post('/api/v1/investments/transactions')
      .set('Cookie', userB.cookie)
      .send({
        asset_id: assetBRes.body.data.id,
        transaction_type: 'buy',
        quantity: 10,
        unit_price_cents: 4000,
        fees_cents: 0,
        transaction_date: '2026-05-09',
      });
    expect(invTxBRes.status).toBe(201);

    // Same reference_date patrimonial snapshot for User B must not conflict with User A
    const dashBRes = await request(app).get('/api/v1/dashboard/summary').set('Cookie', userB.cookie);
    expect(dashBRes.status).toBe(200);
    const evoBRes = await request(app).get('/api/v1/dashboard/evolution').set('Cookie', userB.cookie);
    expect(evoBRes.status).toBe(200);

    // User B list endpoints must not leak User A's records
    const listIncB = await request(app).get('/api/v1/finance/incomes').set('Cookie', userB.cookie);
    expect(listIncB.status).toBe(200);
    expect(listIncB.body.data).toHaveLength(0);

    const listExpB = await request(app).get('/api/v1/finance/expenses').set('Cookie', userB.cookie);
    expect(listExpB.status).toBe(200);
    expect(listExpB.body.data).toHaveLength(0);

    const listCardsB = await request(app).get('/api/v1/credit-cards').set('Cookie', userB.cookie);
    expect(listCardsB.status).toBe(200);
    expect(listCardsB.body.data.cards).toHaveLength(0);

    const listDivB = await request(app).get('/api/v1/dividends').set('Cookie', userB.cookie);
    expect(listDivB.status).toBe(200);
    expect(listDivB.body.data).toHaveLength(0);

    const listFiB = await request(app)
      .get('/api/v1/investments/fixed-income')
      .set('Cookie', userB.cookie);
    expect(listFiB.status).toBe(200);
    expect(listFiB.body.data.items).toHaveLength(0);

    // --- Cross-tenant access checks: User B receives 404 on every resource owned by User A ---
    const crossChecks: Array<[string, request.Response]> = [
      [
        'PUT category',
        await request(app)
          .put(`/api/v1/finance/categories/${catAId}`)
          .set('Cookie', userB.cookie)
          .send({ name: 'Hijack' }),
      ],
      [
        'DELETE category',
        await request(app).delete(`/api/v1/finance/categories/${catAId}`).set('Cookie', userB.cookie),
      ],
      [
        'PUT income',
        await request(app)
          .put(`/api/v1/finance/incomes/${incomeAId}`)
          .set('Cookie', userB.cookie)
          .send({ description: 'Hijack' }),
      ],
      [
        'DELETE income',
        await request(app).delete(`/api/v1/finance/incomes/${incomeAId}`).set('Cookie', userB.cookie),
      ],
      [
        'PUT expense',
        await request(app)
          .put(`/api/v1/finance/expenses/${expenseAId}`)
          .set('Cookie', userB.cookie)
          .send({ description: 'Hijack' }),
      ],
      [
        'DELETE expense',
        await request(app).delete(`/api/v1/finance/expenses/${expenseAId}`).set('Cookie', userB.cookie),
      ],
      [
        'PUT credit-card',
        await request(app)
          .put(`/api/v1/credit-cards/${cardAId}`)
          .set('Cookie', userB.cookie)
          .send({ name: 'Hijack' }),
      ],
      [
        'DELETE credit-card',
        await request(app).delete(`/api/v1/credit-cards/${cardAId}`).set('Cookie', userB.cookie),
      ],
      [
        'GET credit-card analytics',
        await request(app).get(`/api/v1/credit-cards/${cardAId}/analytics`).set('Cookie', userB.cookie),
      ],
      [
        'GET credit-card invoice',
        await request(app)
          .get(`/api/v1/credit-cards/${cardAId}/invoices/2026-05`)
          .set('Cookie', userB.cookie),
      ],
      [
        'POST credit-card invoice pay',
        await request(app)
          .post(`/api/v1/credit-cards/${cardAId}/invoices/2026-05/pay`)
          .set('Cookie', userB.cookie)
          .send({}),
      ],
      [
        'POST credit-card invoice reopen',
        await request(app)
          .post(`/api/v1/credit-cards/${cardAId}/invoices/2026-05/reopen`)
          .set('Cookie', userB.cookie),
      ],
      [
        'GET asset',
        await request(app).get(`/api/v1/investments/assets/${assetAId}`).set('Cookie', userB.cookie),
      ],
      [
        'PUT asset',
        await request(app)
          .put(`/api/v1/investments/assets/${assetAId}`)
          .set('Cookie', userB.cookie)
          .send({ name: 'Hijack' }),
      ],
      [
        'DELETE asset',
        await request(app).delete(`/api/v1/investments/assets/${assetAId}`).set('Cookie', userB.cookie),
      ],
      [
        'GET asset prices',
        await request(app)
          .get(`/api/v1/investments/assets/${assetAId}/prices`)
          .set('Cookie', userB.cookie),
      ],
      [
        'POST asset price',
        await request(app)
          .post(`/api/v1/investments/assets/${assetAId}/prices`)
          .set('Cookie', userB.cookie)
          .send({ price_cents: 9999, reference_date: '2026-05-11' }),
      ],
      [
        'PATCH investment transaction',
        await request(app)
          .patch(`/api/v1/investments/transactions/${invTxAId}`)
          .set('Cookie', userB.cookie)
          .send({ fees_cents: 100 }),
      ],
      [
        'DELETE investment transaction',
        await request(app)
          .delete(`/api/v1/investments/transactions/${invTxAId}`)
          .set('Cookie', userB.cookie),
      ],
      [
        'POST fixed-income redeem',
        await request(app)
          .post(`/api/v1/investments/fixed-income/${fixedIncomeAId}/redeem`)
          .set('Cookie', userB.cookie)
          .send({ yield_cents: 1000 }),
      ],
      [
        'DELETE fixed-income',
        await request(app)
          .delete(`/api/v1/investments/fixed-income/${fixedIncomeAId}`)
          .set('Cookie', userB.cookie),
      ],
      [
        'GET dividend',
        await request(app).get(`/api/v1/dividends/${dividendAId}`).set('Cookie', userB.cookie),
      ],
      [
        'PUT dividend',
        await request(app)
          .put(`/api/v1/dividends/${dividendAId}`)
          .set('Cookie', userB.cookie)
          .send({ notes: 'Hijack' }),
      ],
      [
        'PATCH dividend status',
        await request(app)
          .patch(`/api/v1/dividends/${dividendAId}/status`)
          .set('Cookie', userB.cookie)
          .send({ payment_status: 'paid' }),
      ],
      [
        'DELETE dividend',
        await request(app).delete(`/api/v1/dividends/${dividendAId}`).set('Cookie', userB.cookie),
      ],
    ];

    for (const [label, res] of crossChecks) {
      expect(res.status, label).toBe(404);
    }

    // --- Admin-only endpoints must reject User B (member) with 403 ---
    const adminOnlyChecks = await Promise.all([
      request(app).get('/api/v1/backup').set('Cookie', userB.cookie),
      request(app).post('/api/v1/backup').set('Cookie', userB.cookie),
      request(app).get('/api/v1/backup/any.db/download').set('Cookie', userB.cookie),
      request(app)
        .post('/api/v1/backup/restore')
        .set('Cookie', userB.cookie)
        .send({ filename: 'any.db', confirm: true, currentPassword: userBPassword }),
      request(app).get('/api/v1/users').set('Cookie', userB.cookie),
      request(app)
        .post('/api/v1/users')
        .set('Cookie', userB.cookie)
        .send({
          name: 'Hacker',
          username: 'hacker',
          email: 'hacker@aureon.test',
          password: 'Password123',
          role: 'admin',
        }),
      request(app).get('/api/v1/settings/system').set('Cookie', userB.cookie),
    ]);

    for (const res of adminOnlyChecks) {
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('ADMIN_REQUIRED');
    }

    // --- JSON Export/Import isolation & UUID remapping ---
    const exportARes = await request(app).get('/api/v1/backup/export').set('Cookie', userA.cookie);
    expect(exportARes.status).toBe(200);
    const exportAPayload = JSON.parse(exportARes.text);

    const exportBRes = await request(app).get('/api/v1/backup/export').set('Cookie', userB.cookie);
    expect(exportBRes.status).toBe(200);
    const exportBPayload = JSON.parse(exportBRes.text);

    expect(exportAPayload.data.incomes).toHaveLength(1);
    expect(exportAPayload.data.creditCards).toHaveLength(1);
    expect(exportAPayload.data.fixedIncomeInvestments).toHaveLength(1);
    expect(exportAPayload.data.dividends).toHaveLength(1);

    expect(exportBPayload.data.incomes).toHaveLength(0);
    expect(exportBPayload.data.assets).toHaveLength(1);
    expect(exportBPayload.data.assets[0].name).toBe('Petrobras User B');

    // User B imports User A's exported JSON -> must succeed with remapped UUIDs and keep User A intact
    const importIntoBRes = await request(app)
      .post('/api/v1/backup/import')
      .set('Cookie', userB.cookie)
      .send({ ...exportAPayload, currentPassword: userBPassword });
    expect(importIntoBRes.status).toBe(200);
    expect(importIntoBRes.body.data.imported.incomes).toBe(1);
    expect(importIntoBRes.body.data.imported.creditCards).toBe(1);
    expect(importIntoBRes.body.data.imported.assets).toBe(1);
    expect(importIntoBRes.body.data.imported.dividends).toBe(1);
    expect(importIntoBRes.body.data.imported.fixedIncomeInvestments).toBe(1);

    // User B now has the imported data with brand-new IDs
    const incomesBAfterImport = await request(app)
      .get('/api/v1/finance/incomes')
      .set('Cookie', userB.cookie);
    expect(incomesBAfterImport.status).toBe(200);
    expect(incomesBAfterImport.body.data).toHaveLength(1);
    expect(incomesBAfterImport.body.data[0].description).toBe('Salário A');
    expect(incomesBAfterImport.body.data[0].id).not.toBe(incomeAId);

    // User A's data must remain 100% intact with original IDs
    const [incomesAAfter, expensesAAfter, cardsAAfter, assetsAAfter, divsAAfter, fiAAfter] =
      await Promise.all([
        request(app).get('/api/v1/finance/incomes').set('Cookie', userA.cookie),
        request(app).get('/api/v1/finance/expenses').set('Cookie', userA.cookie),
        request(app).get('/api/v1/credit-cards').set('Cookie', userA.cookie),
        request(app).get('/api/v1/investments/assets').set('Cookie', userA.cookie),
        request(app).get('/api/v1/dividends').set('Cookie', userA.cookie),
        request(app).get('/api/v1/investments/fixed-income').set('Cookie', userA.cookie),
      ]);

    expect(incomesAAfter.body.data).toHaveLength(1);
    expect(incomesAAfter.body.data[0].id).toBe(incomeAId);
    expect(expensesAAfter.body.data).toHaveLength(1);
    expect(expensesAAfter.body.data[0].id).toBe(expenseAId);
    expect(cardsAAfter.body.data.cards).toHaveLength(1);
    expect(cardsAAfter.body.data.cards[0].id).toBe(cardAId);
    expect(assetsAAfter.body.data).toHaveLength(1);
    expect(assetsAAfter.body.data[0].id).toBe(assetAId);
    expect(divsAAfter.body.data).toHaveLength(1);
    expect(divsAAfter.body.data[0].id).toBe(dividendAId);
    expect(fiAAfter.body.data.items).toHaveLength(1);
    expect(fiAAfter.body.data.items[0].id).toBe(fixedIncomeAId);
  });
});
