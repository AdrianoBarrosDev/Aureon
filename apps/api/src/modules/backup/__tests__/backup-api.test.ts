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
  setDatabase,
} from '../../../database/connection.js';
import { runMigrations } from '../../../database/migrator.js';
import { BackupService } from '../services/backup.service.js';
import { RestoreService } from '../services/restore.service.js';

describe('Backup, Portability & Restore API (/api/v1/backup)', () => {
  let tempDir: string;
  let dbPath: string;
  let backupsDir: string;
  let originalDataDir: string;
  let originalBackupsDir: string | undefined;

  beforeEach(() => {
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

  it('cria backup físico com checkpoint WAL, manifesto SHA-256, lista e permite download', async () => {
    const app = createApp();

    // Seed some data so WAL has activity
    const catRes = await request(app).post('/api/v1/finance/categories').send({
      name: 'Bônus',
      category_type: 'income',
    });
    expect(catRes.status).toBe(201);

    const createRes = await request(app).post('/api/v1/backup');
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

    const listRes = await request(app).get('/api/v1/backup');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.backups).toHaveLength(1);
    expect(listRes.body.data.backups[0].filename).toBe(created.filename);
    expect(listRes.body.data.lastBackupAt).toBe(created.createdAt);

    const downloadRes = await request(app).get(`/api/v1/backup/${created.filename}/download`);
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.headers['content-disposition']).toContain(created.filename);
  });

  it('exporta JSON completo e importa em transação única rejeitando payloads inválidos antes de escrever', async () => {
    const app = createApp();

    // Create income and asset
    const catRes = await request(app).post('/api/v1/finance/categories').send({
      name: 'Consultoria',
      category_type: 'income',
    });
    const categoryId = catRes.body.data.id as string;

    const incRes = await request(app).post('/api/v1/finance/incomes').send({
      category_id: categoryId,
      description: 'Projeto Alpha',
      amount_cents: 500000,
      received_date: '2026-05-01',
    });
    expect(incRes.status).toBe(201);

    // Export JSON
    const exportRes = await request(app).get('/api/v1/backup/export');
    expect(exportRes.status).toBe(200);
    expect(exportRes.headers['content-disposition']).toMatch(
      /attachment; filename="aureon-export-\d{4}-\d{2}-\d{2}\.json"/,
    );

    const exportedPayload = JSON.parse(exportRes.text);
    expect(exportedPayload.version).toBe('1.0');
    expect(exportedPayload.appVersion).toBe('3.0');
    expect(exportedPayload.data.incomes).toHaveLength(1);
    expect(exportedPayload.data.incomes[0].description).toBe('Projeto Alpha');

    // Attempt invalid import (must fail validation BEFORE touching existing data)
    const invalidImportRes = await request(app).post('/api/v1/backup/import').send({
      version: '2.0',
      exportDate: '2026-05-01T00:00:00.000Z',
      appVersion: '3.0',
      data: {},
    });
    expect(invalidImportRes.status).toBe(400);

    // Existing data must remain intact
    const incomesAfterInvalid = await request(app).get('/api/v1/finance/incomes');
    expect(incomesAfterInvalid.status).toBe(200);
    expect(incomesAfterInvalid.body.data).toHaveLength(1);

    // Add another income, then import original snapshot -> should restore exact exported state
    await request(app).post('/api/v1/finance/incomes').send({
      category_id: categoryId,
      description: 'Projeto Beta',
      amount_cents: 100000,
      received_date: '2026-05-02',
    });

    const importRes = await request(app).post('/api/v1/backup/import').send(exportedPayload);
    expect(importRes.status).toBe(200);
    expect(importRes.body.data.imported.incomes).toBe(1);

    const incomesAfterRestore = await request(app).get('/api/v1/finance/incomes');
    expect(incomesAfterRestore.body.data).toHaveLength(1);
    expect(incomesAfterRestore.body.data[0].description).toBe('Projeto Alpha');
  });

  it('executa restauração segura com backup preventivo, rejeita corrompidos e reabre banco sem reiniciar', async () => {
    const app = createApp();

    // 1. Create initial state and take backup
    const catRes = await request(app).post('/api/v1/finance/categories').send({
      name: 'Inicial',
      category_type: 'income',
    });
    const catId = catRes.body.data.id as string;

    const backupRes = await request(app).post('/api/v1/backup');
    expect(backupRes.status).toBe(201);
    const backupFilename = backupRes.body.data.filename as string;

    // 2. Mutate database after backup
    await request(app).post('/api/v1/finance/incomes').send({
      category_id: catId,
      description: 'Depois do Backup',
      amount_cents: 250000,
      received_date: '2026-05-10',
    });

    const beforeRestore = await request(app).get('/api/v1/finance/incomes');
    expect(beforeRestore.body.data).toHaveLength(1);

    // 3. Reject missing confirmation
    const noConfirmRes = await request(app)
      .post('/api/v1/backup/restore')
      .send({ filename: backupFilename, confirm: false });
    expect(noConfirmRes.status).toBe(400);

    // 4. Reject path traversal
    const traversalRes = await request(app)
      .post('/api/v1/backup/restore')
      .send({ filename: '../aureon.db', confirm: true });
    expect(traversalRes.status).toBe(400);

    // 5. Reject corrupted backup file
    const corruptName = 'corrupted-backup.db';
    fs.writeFileSync(path.join(backupsDir, corruptName), 'not-a-sqlite-database', 'utf-8');
    const corruptRes = await request(app)
      .post('/api/v1/backup/restore')
      .send({ filename: corruptName, confirm: true });
    expect(corruptRes.status).toBe(400);
    expect(corruptRes.body.error.code).toBe('CORRUPTED_BACKUP_FILE');

    // 6. Execute valid restore
    const restoreRes = await request(app)
      .post('/api/v1/backup/restore')
      .send({ filename: backupFilename, confirm: true });
    expect(restoreRes.status).toBe(200);
    expect(restoreRes.body.data.restoredFrom).toBe(backupFilename);
    expect(restoreRes.body.data.safetyBackup).toMatch(/^pre-restore-safety-backup-.*\.db$/);
    expect(restoreRes.body.data.integrity).toBe('ok');

    // Verify safety backup exists on disk
    expect(fs.existsSync(path.join(backupsDir, restoreRes.body.data.safetyBackup))).toBe(true);

    // Verify active connection was reopened and reflects pre-mutation state
    const afterRestore = await request(app).get('/api/v1/finance/incomes');
    expect(afterRestore.status).toBe(200);
    expect(afterRestore.body.data).toHaveLength(0);
  });

  it('realiza rollback para o backup preventivo caso a verificação pós-restauração falhe', async () => {
    const app = createApp();

    const backupRes = await request(app).post('/api/v1/backup');
    const backupFilename = backupRes.body.data.filename as string;

    // Add an income after backup so we can verify rollback preserves current state
    const catRes = await request(app).post('/api/v1/finance/categories').send({
      name: 'Pós-Backup',
      category_type: 'income',
    });
    await request(app).post('/api/v1/finance/incomes').send({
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
    const incomesRes = await request(app).get('/api/v1/finance/incomes');
    expect(incomesRes.status).toBe(200);
    expect(incomesRes.body.data).toHaveLength(1);
    expect(incomesRes.body.data[0].description).toBe('Registro Preservado no Rollback');
  });
});
