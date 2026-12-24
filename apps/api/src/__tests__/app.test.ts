import { describe, it, expect, beforeEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../app.js';
import { resetTestDatabase } from './helpers/db-test-helper.js';

describe('Express App & Healthcheck', () => {
  beforeEach(async () => {
    await resetTestDatabase();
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
});
