import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { createDatabaseConnection, setDatabase, closeDatabase } from '../database/connection.js';
import { runMigrations } from '../database/migrator.js';

describe('Express App & Healthcheck', () => {
  beforeEach(() => {
    const db = createDatabaseConnection(':memory:');
    runMigrations(db);
    setDatabase(db);
  });

  afterEach(() => {
    closeDatabase();
  });

  it('GET /health deve responder 200 com contrato padrão e headers do Helmet', async () => {
    const app = createApp();
    const res = await request(app).get('/health');

    expect(res.status).toBe(200);
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.database).toBe('ok');
  });

  it('GET /api/v1 deve responder 200 com metadados da API', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v1');

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: {
        name: 'Aureon API',
        version: 'v1',
      },
    });
  });

  it('rotas privadas devem retornar 401 AUTH_REQUIRED sem sessão autenticada', async () => {
    const app = createApp();

    const settingsRes = await request(app).get('/api/v1/settings');
    expect(settingsRes.status).toBe(401);
    expect(settingsRes.body.error.code).toBe('AUTH_REQUIRED');

    const financeRes = await request(app).get('/api/v1/finance/categories');
    expect(financeRes.status).toBe(401);
    expect(financeRes.body.error.code).toBe('AUTH_REQUIRED');

    const usersRes = await request(app).get('/api/v1/users');
    expect(usersRes.status).toBe(401);
    expect(usersRes.body.error.code).toBe('AUTH_REQUIRED');
  });

  it('deve retornar 404 formatado no contrato padrão para rota inexistente', async () => {
    const app = createApp();
    const res = await request(app).get('/api/v1/nao-existe');

    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('ROUTE_NOT_FOUND');
  });

  it('deve servir arquivos estáticos e fallback SPA quando serveStatic=true', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aureon-web-dist-'));
    const assetsDir = path.join(tmpDir, 'assets');
    fs.mkdirSync(assetsDir, { recursive: true });
    fs.writeFileSync(
      path.join(tmpDir, 'index.html'),
      '<!doctype html><html><body>AUREON SPA</body></html>',
    );
    fs.writeFileSync(path.join(assetsDir, 'index-abcd1234.js'), 'console.log("aureon");');

    try {
      const app = createApp({ serveStatic: true, staticDir: tmpDir });

      const spaRes = await request(app).get('/investments');
      expect(spaRes.status).toBe(200);
      expect(spaRes.text).toContain('AUREON SPA');
      expect(spaRes.headers['cache-control']).toContain('no-cache');

      const assetRes = await request(app).get('/assets/index-abcd1234.js');
      expect(assetRes.status).toBe(200);
      expect(assetRes.headers['cache-control']).toContain('immutable');

      const apiNotFound = await request(app).get('/api/v1/nao-existe');
      expect(apiNotFound.status).toBe(404);
      expect(apiNotFound.body.error.code).toBe('ROUTE_NOT_FOUND');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
