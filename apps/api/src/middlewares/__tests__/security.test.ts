import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { closeDatabase, createDatabaseConnection, setDatabase } from '../../database/connection.js';
import { runMigrations } from '../../database/migrator.js';
import { generalRateLimiter, pinRateLimiter, sensitiveRateLimiter } from '../rate-limiter.js';
import { isLocalHostname } from '../origin-validator.js';

describe('Local Network Security, Rate Limiting & Local PIN', () => {
  beforeEach(() => {
    const db = createDatabaseConnection(':memory:');
    runMigrations(db);
    setDatabase(db);
    generalRateLimiter.reset();
    pinRateLimiter.reset();
    sensitiveRateLimiter.reset();
  });

  afterEach(() => {
    closeDatabase();
  });

  describe('originValidator / isLocalHostname', () => {
    it('aceita hostnames e IPs RFC 1918 locais e rejeita externos', () => {
      expect(isLocalHostname('localhost')).toBe(true);
      expect(isLocalHostname('127.0.0.1')).toBe(true);
      expect(isLocalHostname('::1')).toBe(true);
      expect(isLocalHostname('192.168.1.50')).toBe(true);
      expect(isLocalHostname('10.0.0.12')).toBe(true);
      expect(isLocalHostname('172.16.0.5')).toBe(true);
      expect(isLocalHostname('172.31.255.1')).toBe(true);

      expect(isLocalHostname('172.32.0.1')).toBe(false);
      expect(isLocalHostname('8.8.8.8')).toBe(false);
      expect(isLocalHostname('evil.example.com')).toBe(false);
    });

    it('bloqueia requisições com Host externo com HTTP 403', async () => {
      const app = createApp();
      const res = await request(app).get('/api/v1').set('Host', 'evil.example.com');

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('FORBIDDEN_HOST');
    });

    it('bloqueia requisições com Origin externo com HTTP 403', async () => {
      const app = createApp();
      const res = await request(app)
        .get('/api/v1')
        .set('Host', 'localhost:3000')
        .set('Origin', 'https://attacker.com');

      expect(res.status).toBe(403);
      expect(res.body.success).toBe(false);
      expect(res.body.error.code).toBe('FORBIDDEN_ORIGIN');
    });

    it('permite requisições com Origin da rede local e retorna headers CORS locais', async () => {
      const app = createApp();
      const res = await request(app)
        .get('/api/v1')
        .set('Host', '192.168.1.10:3000')
        .set('Origin', 'http://192.168.1.10:5173');

      expect(res.status).toBe(200);
      expect(res.headers['access-control-allow-origin']).toBe('http://192.168.1.10:5173');
    });
  });

  describe('Local PIN & Rate Limiting', () => {
    it('configura PIN, exige PIN em /api/v1/backup/restore e valida via /api/v1/auth/verify-pin', async () => {
      const app = createApp();

      // Sem PIN configurado, status informa pinConfigured=false
      const initialStatus = await request(app).get('/api/v1/auth/status');
      expect(initialStatus.status).toBe(200);
      expect(initialStatus.body.data.pinConfigured).toBe(false);

      // Configura PIN local
      const setRes = await request(app).post('/api/v1/settings/pin').send({ pin: '1234' });
      expect(setRes.status).toBe(200);

      // Status agora informa pinConfigured=true
      const statusAfter = await request(app).get('/api/v1/auth/status');
      expect(statusAfter.status).toBe(200);
      expect(statusAfter.body.data.pinConfigured).toBe(true);

      // Verifica PIN válido
      const verifyOk = await request(app).post('/api/v1/auth/verify-pin').send({ pin: '1234' });
      expect(verifyOk.status).toBe(200);
      expect(verifyOk.body.data.valid).toBe(true);

      // Endpoint crítico /api/v1/backup/restore bloqueia sem PIN
      const restoreNoPin = await request(app)
        .post('/api/v1/backup/restore')
        .send({ filename: 'nonexistent.db' });
      expect(restoreNoPin.status).toBe(401);
      expect(restoreNoPin.body.error.code).toBe('PIN_REQUIRED');

      // Endpoint crítico /api/v1/backup/restore bloqueia com PIN inválido
      const restoreBadPin = await request(app)
        .post('/api/v1/backup/restore')
        .set('X-Local-Pin', '9999')
        .send({ filename: 'nonexistent.db' });
      expect(restoreBadPin.status).toBe(401);
      expect(restoreBadPin.body.error.code).toBe('INVALID_PIN');
    });

    it('aplica rate limiting em tentativas sucessivas de verify-pin', async () => {
      const app = createApp();
      await request(app).post('/api/v1/settings/pin').send({ pin: '4321' });
      pinRateLimiter.reset();

      for (let i = 0; i < 5; i += 1) {
        const res = await request(app).post('/api/v1/auth/verify-pin').send({ pin: '0000' });
        expect(res.status).toBe(401);
      }

      const limited = await request(app).post('/api/v1/auth/verify-pin').send({ pin: '0000' });
      expect(limited.status).toBe(429);
      expect(limited.body.error.code).toBe('RATE_LIMIT_EXCEEDED');
    });
  });
});
