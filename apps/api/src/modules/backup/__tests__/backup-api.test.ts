import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../app.js';
import { env } from '../../../config/env.js';
import {
  closeDatabase,
  createDatabaseConnection,
  getDatabase,
  setDatabase,
} from '../../../database/connection.js';
import { runMigrations } from '../../../database/migrator.js';
import {
  authRateLimiter,
  generalRateLimiter,
  sensitiveRateLimiter,
} from '../../../middlewares/rate-limiter.js';
import {
  createTestAdminAndLogin,
  registerAndLoginUser,
} from '../../../__tests__/helpers/auth-test-helper.js';
import { BackupService } from '../services/backup.service.js';
import { RestoreService } from '../services/restore.service.js';

describe('Backup, Portability & Restore API (/api/v1/backup)', () => {
  let tempDir: string;
  let dbPath: string;
  let backupsDir: string;
  let originalDataDir: string;
  let originalBackupsDir: string | undefined;

  beforeEach(() => {
    generalRateLimiter.reset();
    authRateLimiter.reset();
    sensitiveRateLimiter.reset();

    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aureon-backup-test-'));
    const dataDir = path.join(tempDir, 'data');
    backupsDir = path.join(tempDir, 'backups');
    fs.mkdirSync(dataDir, { recursive: true });
    fs.mkdirSync(backupsDir, { recursive: true });

    dbPath = path.join(dataDir, 'aureon.db');
    originalDataDir = env.DATA_DIR;
    originalBackupsDir = env.BACKUPS_DIR;

    env.DATA_DIR = dataDir;
    env.BACKUPS_DIR = backupsDir;

    const db = createDatabaseConnection(dbPath);
    runMigrations(db);
    setDatabase(db, dbPath);
  });

  afterEach(() => {
    closeDatabase();
    env.DATA_DIR = originalDataDir;
    env.BACKUPS_DIR = originalBackupsDir;
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('cria backup físico (somente admin) com checkpoint WAL, manifesto SHA-256, lista e permite download', async () => {
    const app = createApp();
    const adminPassword = 'AdminPassword1';
    const admin = await createTestAdminAndLogin(app, { password: adminPassword });
    const member = await registerAndLoginUser(app, {
      username: 'member_bkp',
      email: 'member_bkp@aureon.test',
      password: 'MemberPassword1',
    });

    // Unauthenticated must receive 401
    const unauthRes = await request(app).get('/api/v1/backup');
    expect(unauthRes.status).toBe(401);

    // Seed some data so WAL has activity
    const catRes = await request(app)
      .post('/api/v1/finance/categories')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Bônus',
        category_type: 'income',
      });
    expect(catRes.status).toBe(201);

    // Member is blocked on physical backup endpoints
    const memberCreate = await request(app).post('/api/v1/backup').set('Cookie', member.cookie);
    expect(memberCreate.status).toBe(403);
    expect(memberCreate.body.error.code).toBe('ADMIN_REQUIRED');

    const memberList = await request(app).get('/api/v1/backup').set('Cookie', member.cookie);
    expect(memberList.status).toBe(403);

    const createRes = await request(app).post('/api/v1/backup').set('Cookie', admin.cookie);
    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);

    const created = createRes.body.data;
    expect(created.filename).toMatch(/^backup-\d{4}-\d{2}-\d{2}-\d{6}(?:-\d+)?\.db$/);
    expect(created.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(created.integrityStatus).toBe('ok');
    expect(created.sizeBytes).toBeGreaterThan(0);

    const dbFile = path.join(backupsDir, created.filename);
    const metaFile = dbFile.replace(/\.db$/, '.meta.json');
    expect(fs.existsSync(dbFile)).toBe(true);
    expect(fs.existsSync(metaFile)).toBe(true);

    const listRes = await request(app).get('/api/v1/backup').set('Cookie', admin.cookie);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.backups).toHaveLength(1);
    expect(listRes.body.data.backups[0].filename).toBe(created.filename);
    expect(listRes.body.data.lastBackupAt).toBe(created.createdAt);

    const memberDownload = await request(app)
      .get(`/api/v1/backup/${created.filename}/download`)
      .set('Cookie', member.cookie);
    expect(memberDownload.status).toBe(403);

    const downloadRes = await request(app)
      .get(`/api/v1/backup/${created.filename}/download`)
      .set('Cookie', admin.cookie);
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.headers['content-disposition']).toContain(created.filename);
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
    const db = getDatabase();
    const incRow = db
      .prepare('SELECT id FROM income WHERE user_id = ?')
      .get(member.user.id) as { id: string };
    const cashRow = db
      .prepare('SELECT reference_id FROM cash_transactions WHERE user_id = ?')
      .get(member.user.id) as { reference_id: string };
    expect(incRow.id).not.toBe('legacy-inc-1');
    expect(cashRow.reference_id).toBe(incRow.id);
  });

  it('executa restauração segura (somente admin) com backup preventivo, rejeita corrompidos e reabre banco sem reiniciar', async () => {
    const app = createApp();
    const adminPassword = 'AdminPassword1';
    const admin = await createTestAdminAndLogin(app, { password: adminPassword });

    // 1. Create initial state and take backup
    const catRes = await request(app)
      .post('/api/v1/finance/categories')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Inicial',
        category_type: 'income',
      });
    const catId = catRes.body.data.id as string;

    const backupRes = await request(app).post('/api/v1/backup').set('Cookie', admin.cookie);
    expect(backupRes.status).toBe(201);
    const backupFilename = backupRes.body.data.filename as string;

    // 2. Mutate database after backup
    await request(app)
      .post('/api/v1/finance/incomes')
      .set('Cookie', admin.cookie)
      .send({
        category_id: catId,
        description: 'Depois do Backup',
        amount_cents: 250000,
        received_date: '2026-05-10',
      });

    const beforeRestore = await request(app)
      .get('/api/v1/finance/incomes')
      .set('Cookie', admin.cookie);
    expect(beforeRestore.body.data).toHaveLength(1);

    // 3. Reject missing confirmation
    const noConfirmRes = await request(app)
      .post('/api/v1/backup/restore')
      .set('Cookie', admin.cookie)
      .send({ filename: backupFilename, confirm: false, currentPassword: adminPassword });
    expect(noConfirmRes.status).toBe(400);

    // 4. Reject path traversal
    const traversalRes = await request(app)
      .post('/api/v1/backup/restore')
      .set('Cookie', admin.cookie)
      .send({ filename: '../aureon.db', confirm: true, currentPassword: adminPassword });
    expect(traversalRes.status).toBe(400);

    // 5. Reject corrupted backup file
    const corruptName = 'corrupted-backup.db';
    fs.writeFileSync(path.join(backupsDir, corruptName), 'not-a-sqlite-database', 'utf-8');
    const corruptRes = await request(app)
      .post('/api/v1/backup/restore')
      .set('Cookie', admin.cookie)
      .send({ filename: corruptName, confirm: true, currentPassword: adminPassword });
    expect(corruptRes.status).toBe(400);
    expect(corruptRes.body.error.code).toBe('CORRUPTED_BACKUP_FILE');

    // 6. Execute valid restore
    const restoreRes = await request(app)
      .post('/api/v1/backup/restore')
      .set('Cookie', admin.cookie)
      .send({ filename: backupFilename, confirm: true, currentPassword: adminPassword });
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.data.restoredFrom).toBe(backupFilename);
    expect(restoreRes.body.data.safetyBackup).toMatch(/^pre-restore-safety-backup-.*\.db$/);
    expect(restoreRes.body.data.integrity).toBe('ok');

    // Verify safety backup exists on disk
    expect(fs.existsSync(path.join(backupsDir, restoreRes.body.data.safetyBackup))).toBe(true);

    // Verify active connection was reopened and reflects pre-mutation state
    const afterRestore = await request(app)
      .get('/api/v1/finance/incomes')
      .set('Cookie', admin.cookie);
    expect(afterRestore.status).toBe(200);
    expect(afterRestore.body.data).toHaveLength(0);
  });

  it('realiza rollback para o backup preventivo caso a verificação pós-restauração falhe', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app, { password: 'AdminPassword1' });

    const backupRes = await request(app).post('/api/v1/backup').set('Cookie', admin.cookie);
    const backupFilename = backupRes.body.data.filename as string;

    // Add an income after backup so we can verify rollback preserves current state
    const catRes = await request(app)
      .post('/api/v1/finance/categories')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Pós-Backup',
        category_type: 'income',
      });
    await request(app)
      .post('/api/v1/finance/incomes')
      .set('Cookie', admin.cookie)
      .send({
        category_id: catRes.body.data.id,
        description: 'Registro Preservado no Rollback',
        amount_cents: 99900,
        received_date: '2026-05-12',
      });

    const restoreService = new RestoreService(new BackupService(backupsDir), () => ({
      ok: false,
      details: ['simulated post-restore corruption'],
    }));

    expect(() => restoreService.restoreFromBackup(backupFilename, true)).toThrowError(
      'Falha ao restaurar banco de dados. O backup preventivo foi restaurado.',
    );

    // Database must be reopened with the safety backup intact
    const incomesRes = await request(app)
      .get('/api/v1/finance/incomes')
      .set('Cookie', admin.cookie);
    expect(incomesRes.status).toBe(200);
    expect(incomesRes.body.data).toHaveLength(1);
    expect(incomesRes.body.data[0].description).toBe('Registro Preservado no Rollback');
  });
});
