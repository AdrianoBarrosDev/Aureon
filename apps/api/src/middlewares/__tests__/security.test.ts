import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../app.js';
import { closeDatabase, createDatabaseConnection, setDatabase } from '../../database/connection.js';
import { runMigrations } from '../../database/migrator.js';
import { createTestAdminAndLogin, registerAndLoginUser } from '../../__tests__/helpers/auth-test-helper.js';
import { authRateLimiter, generalRateLimiter, sensitiveRateLimiter } from '../rate-limiter.js';
import { isLocalHostname } from '../origin-validator.js';

describe('Local Network Security, Rate Limiting & Password Confirmation', () => {
  beforeEach(() => {
    const db = createDatabaseConnection(':memory:');
    runMigrations(db);
    setDatabase(db);
    generalRateLimiter.reset();
    authRateLimiter.reset();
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

    it('permite requisições com Origin da rede local e retorna headers CORS com credentials e Authorization', async () => {
      const app = createApp();
      const res = await request(app)
        .get('/api/v1')
        .set('Host', '192.168.1.10:3000')
        .set('Origin', 'http://192.168.1.10:5173');

      expect(res.status).toBe(200);
      expect(res.headers['access-control-allow-origin']).toBe('http://192.168.1.10:5173');
      expect(res.headers['access-control-allow-credentials']).toBe('true');
      expect(res.headers['access-control-allow-headers']).toContain('Authorization');
    });
  });

  describe('Session Auth, Password Confirmation & Rate Limiting', () => {
    it('exige autenticação, papel admin e confirmação de senha atual em /api/v1/backup/restore', async () => {
      const app = createApp();

      // Sem sessão, /api/v1/backup/restore retorna 401
      const noSession = await request(app)
        .post('/api/v1/backup/restore')
        .send({ filename: 'nonexistent.db', confirm: 'RESTORE' });
      expect(noSession.status).toBe(401);
      expect(noSession.body.error.code).toBe('AUTH_REQUIRED');

      const admin = await createTestAdminAndLogin(app, { password: 'AdminPassword1' });
      const member = await registerAndLoginUser(app, {
        username: 'member_sec',
        email: 'member_sec@aureon.test',
        password: 'MemberPassword1',
      });

      // Usuário member é bloqueado com 403
      const memberRestore = await request(app)
        .post('/api/v1/backup/restore')
        .set('Cookie', member.cookie)
        .send({ filename: 'nonexistent.db', currentPassword: 'MemberPassword1' });
      expect(memberRestore.status).toBe(403);
      expect(memberRestore.body.error.code).toBe('ADMIN_REQUIRED');

      // Admin sem currentPassword recebe 401 PASSWORD_CONFIRMATION_REQUIRED
      const missingPass = await request(app)
        .post('/api/v1/backup/restore')
        .set('Cookie', admin.cookie)
        .send({ filename: 'nonexistent.db' });
      expect(missingPass.status).toBe(401);
      expect(missingPass.body.error.code).toBe('PASSWORD_CONFIRMATION_REQUIRED');

      // Admin com currentPassword incorreta recebe 401 INVALID_PASSWORD
      const wrongPass = await request(app)
        .post('/api/v1/backup/restore')
        .set('Cookie', admin.cookie)
        .send({ filename: 'nonexistent.db', currentPassword: 'WrongPassword' });
      expect(wrongPass.status).toBe(401);
      expect(wrongPass.body.error.code).toBe('INVALID_PASSWORD');
    });

    it('aplica authRateLimiter em /api/v1/auth/login por chave ip:identifier', async () => {
      const app = createApp();
      await createTestAdminAndLogin(app, {
        username: 'rate_user',
        email: 'rate@aureon.test',
        password: 'ValidPassword1',
      });
      authRateLimiter.reset();

      for (let i = 0; i < 10; i += 1) {
        const res = await request(app)
          .post('/api/v1/auth/login')
          .send({ identifier: 'rate_user', password: 'WrongPassword' });
        expect(res.status).toBe(401);
      }

      const limited = await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: 'rate_user', password: 'WrongPassword' });
      expect(limited.status).toBe(429);
      expect(limited.body.error.code).toBe('RATE_LIMIT_EXCEEDED');

      // Outro identificador não é bloqueado pelo bucket do primeiro
      const otherIdentifier = await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: 'other_user', password: 'WrongPassword' });
      expect(otherIdentifier.status).toBe(401);
    });
  });
});
