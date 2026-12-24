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

describe('Backup JSON Portability API (/api/v1/backup)', () => {
  beforeEach(async () => {
    generalRateLimiter.reset();
    authRateLimiter.reset();
    sensitiveRateLimiter.reset();
    await resetTestDatabase();
  });

  it('retorna 404 para rotas removidas de backup físico .db', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app, { password: 'AdminPassword1' });

    expect((await request(app).get('/api/v1/backup').set('Cookie', admin.cookie)).status).toBe(404);
    expect((await request(app).post('/api/v1/backup').set('Cookie', admin.cookie)).status).toBe(
      404,
    );
    expect(
      (await request(app).post('/api/v1/backup/restore').set('Cookie', admin.cookie).send({}))
        .status,
    ).toBe(404);
    expect(
      (await request(app).get('/api/v1/backup/test.db/download').set('Cookie', admin.cookie))
        .status,
    ).toBe(404);
  });

  it('exporta JSON v2.0 completo por usuário e importa com confirmação de senha em transação única', async () => {
    const app = createApp();
    const adminPassword = 'AdminPassword1';
    const admin = await createTestAdminAndLogin(app, { password: adminPassword });

    // Create category, income, credit card, fixed income, asset & settings
    const catRes = await request(app)
      .post('/api/v1/finance/categories')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Consultoria',
        category_type: 'income',
      });
    const categoryId = catRes.body.data.id as string;

    const incRes = await request(app)
      .post('/api/v1/finance/incomes')
      .set('Cookie', admin.cookie)
      .send({
        category_id: categoryId,
        description: 'Projeto Alpha',
        amount_cents: 500000,
        received_date: '2026-05-01',
      });
    expect(incRes.status).toBe(201);

    const cardRes = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Nubank Principal',
        brand: 'mastercard',
        last_four: '4321',
        limit_cents: 500000,
        closing_day: 5,
        due_day: 12,
      });
    expect(cardRes.status).toBe(201);

    const fiRes = await request(app)
      .post('/api/v1/investments/fixed-income')
      .set('Cookie', admin.cookie)
      .send({
        name: 'CDB Liquidez',
        product_type: 'cdb',
        indexer: 'cdi',
        rate_value: 100,
        principal_cents: 100000,
        application_date: '2026-01-10',
      });
    expect(fiRes.status).toBe(201);

    // Export JSON v2.0
    const exportRes = await request(app).get('/api/v1/backup/export').set('Cookie', admin.cookie);
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers['content-disposition']).toMatch(
      /attachment; filename="aureon-export-\d{4}-\d{2}-\d{2}\.json"/,
    );

    const exportedPayload = JSON.parse(exportRes.text);
    expect(exportedPayload.version).toBe('2.0');
    expect(exportedPayload.appVersion).toBe('3.0');
    expect(exportedPayload.data.incomes).toHaveLength(1);
    expect(exportedPayload.data.incomes[0].description).toBe('Projeto Alpha');
    expect(exportedPayload.data.creditCards).toHaveLength(1);
    expect(exportedPayload.data.creditCards[0].name).toBe('Nubank Principal');
    expect(exportedPayload.data.fixedIncomeInvestments).toHaveLength(1);
    expect(exportedPayload.data.userSettings.app_currency).toBe('BRL');

    // Missing or wrong currentPassword on import must fail with 401
    const noPassImport = await request(app)
      .post('/api/v1/backup/import')
      .set('Cookie', admin.cookie)
      .send(exportedPayload);
    expect(noPassImport.status).toBe(401);
    expect(noPassImport.body.error.code).toBe('PASSWORD_CONFIRMATION_REQUIRED');

    const wrongPassImport = await request(app)
      .post('/api/v1/backup/import')
      .set('Cookie', admin.cookie)
      .send({ ...exportedPayload, currentPassword: 'WrongPassword' });
    expect(wrongPassImport.status).toBe(401);
    expect(wrongPassImport.body.error.code).toBe('INVALID_PASSWORD');

    // Attempt invalid import (must fail validation BEFORE touching existing data)
    const invalidImportRes = await request(app)
      .post('/api/v1/backup/import')
      .set('Cookie', admin.cookie)
      .send({
        version: '2.0',
        exportDate: '2026-05-01T00:00:00.000Z',
        appVersion: '3.0',
        data: {},
        currentPassword: adminPassword,
      });
    expect(invalidImportRes.status).toBe(400);

    // Existing data must remain intact
    const incomesAfterInvalid = await request(app)
      .get('/api/v1/finance/incomes')
      .set('Cookie', admin.cookie);
    expect(incomesAfterInvalid.status).toBe(200);
    expect(incomesAfterInvalid.body.data).toHaveLength(1);

    // Add another income, then import original snapshot -> should restore exact exported state with remapped UUIDs
    await request(app)
      .post('/api/v1/finance/incomes')
      .set('Cookie', admin.cookie)
      .send({
        category_id: categoryId,
        description: 'Projeto Beta',
        amount_cents: 100000,
        received_date: '2026-05-02',
      });

    const importRes = await request(app)
      .post('/api/v1/backup/import')
      .set('Cookie', admin.cookie)
      .send({ ...exportedPayload, currentPassword: adminPassword });
    expect(importRes.status).toBe(200);
    expect(importRes.body.data.imported.incomes).toBe(1);
    expect(importRes.body.data.imported.creditCards).toBe(1);
    expect(importRes.body.data.imported.fixedIncomeInvestments).toBe(1);

    const incomesAfterRestore = await request(app)
      .get('/api/v1/finance/incomes')
      .set('Cookie', admin.cookie);
    expect(incomesAfterRestore.body.data).toHaveLength(1);
    expect(incomesAfterRestore.body.data[0].description).toBe('Projeto Alpha');
    expect(incomesAfterRestore.body.data[0].id).not.toBe(exportedPayload.data.incomes[0].id);
  });

  it('mantém retrocompatibilidade na importação de JSON v1.0 e garante categorias fallback', async () => {
    const app = createApp();
    const userPassword = 'MemberPassword1';
    const admin = await createTestAdminAndLogin(app, { password: 'AdminPassword1' });
    expect(admin.user.role).toBe('admin');
    const member = await registerAndLoginUser(app, {
      username: 'legacy_importer',
      email: 'legacy@aureon.test',
      password: userPassword,
    });

    const legacyV1Payload = {
      version: '1.0',
      exportDate: '2026-01-01T00:00:00.000Z',
      appVersion: '3.0',
      data: {
        categories: [
          {
            id: 'cat_inc_other',
            name: 'Outras Receitas',
            category_type: 'income',
            color: '#6B7280',
            created_at: '2026-01-01 00:00:00',
          },
        ],
        incomes: [
          {
            id: 'legacy-inc-1',
            category_id: 'cat_inc_other',
            description: 'Receita Legada v1',
            amount_cents: 12345,
            received_date: '2026-01-15',
            recurrence: 'none',
            notes: null,
            created_at: '2026-01-15 00:00:00',
            updated_at: '2026-01-15 00:00:00',
          },
        ],
        expenses: [],
        cashTransactions: [
          {
            id: 'legacy-cash-1',
            transaction_type: 'inflow',
            amount_cents: 12345,
            transaction_date: '2026-01-15',
            description: 'Receita Legada v1',
            reference_type: 'income',
            reference_id: 'legacy-inc-1',
            created_at: '2026-01-15 00:00:00',
          },
        ],
        assets: [],
        assetPrices: [],
        investmentTransactions: [],
        dividends: [],
      },
      currentPassword: userPassword,
    };

    const importRes = await request(app)
      .post('/api/v1/backup/import')
      .set('Cookie', member.cookie)
      .send(legacyV1Payload);
    expect(importRes.status).toBe(200);
    expect(importRes.body.data.imported.incomes).toBe(1);

    const categoriesRes = await request(app)
      .get('/api/v1/finance/categories')
      .set('Cookie', member.cookie);
    expect(categoriesRes.status).toBe(200);
    const categories = categoriesRes.body.data as Array<{
      fallback_key: string | null;
      is_protected: boolean;
    }>;
    expect(categories.some((c) => c.fallback_key === 'income_other' && c.is_protected)).toBe(true);
    expect(categories.some((c) => c.fallback_key === 'expense_other' && c.is_protected)).toBe(true);

    // Cash transaction reference_id must be remapped to the new income id
    const incRow = await prisma.income.findFirstOrThrow({
      where: { user_id: member.user.id },
      select: { id: true },
    });
    const cashRow = await prisma.cashTransaction.findFirstOrThrow({
      where: { user_id: member.user.id },
      select: { reference_id: true },
    });
    expect(incRow.id).not.toBe('legacy-inc-1');
    expect(cashRow.reference_id).toBe(incRow.id);
  });
});
