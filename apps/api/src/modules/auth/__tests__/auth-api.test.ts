import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../app.js';
import {
  closeDatabase,
  createDatabaseConnection,
  getDatabase,
  setDatabase,
} from '../../../database/connection.js';
import { DEFAULT_MIGRATIONS_DIR, runMigrations } from '../../../database/migrator.js';
import { authRateLimiter, generalRateLimiter, sensitiveRateLimiter } from '../../../middlewares/rate-limiter.js';
import {
  createTestAdminAndLogin,
  extractSessionCookie,
  registerAndLoginUser,
} from '../../../__tests__/helpers/auth-test-helper.js';
import {
  getOrCreateJwtSecret,
  hashPassword,
  SESSION_COOKIE_NAME,
  signJwt,
} from '../crypto.utils.js';

describe('Auth, Users & Settings API', () => {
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

  it('aplica 016_multi_user_accounts.sql e localMigrationsDir temporária atribuindo registros legados', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aureon-local-mig-'));
    const db = createDatabaseConnection(':memory:');

    try {
      // Simula migration local privada gerada dinamicamente sem credenciais fixas no código
      const adminPassHash = hashPassword('TempSeedPass99');
      const localSql = `
        INSERT INTO users (id, name, username, email, password_hash, role, is_active, token_version)
        VALUES ('usr_seed', 'Seed Admin', 'seed_admin', 'seed@aureon.local', '${adminPassHash}', 'admin', 1, 1);

        UPDATE financial_categories SET user_id = 'usr_seed' WHERE user_id IS NULL;

        INSERT OR IGNORE INTO user_settings (user_id, key, value, updated_at)
        VALUES (
          'usr_seed',
          'app_currency',
          COALESCE((SELECT value FROM system_settings WHERE key = '_legacy_app_currency'), 'BRL'),
          datetime('now')
        );
        DELETE FROM system_settings WHERE key IN ('_legacy_app_currency', '_legacy_cdi_annual_rate');
      `;
      fs.writeFileSync(path.join(tmpDir, '001_seed_test.sql'), localSql, 'utf8');

      const result = runMigrations(db, DEFAULT_MIGRATIONS_DIR, tmpDir);
      expect(result.applied).toContain('016_multi_user_accounts.sql');
      expect(result.applied).toContain('local:001_seed_test.sql');

      closeDatabase();
      setDatabase(db);
      const app = createApp();

      const loginRes = await request(app)
        .post('/api/v1/auth/login')
        .send({ identifier: 'seed_admin', password: 'TempSeedPass99' });
      expect(loginRes.status).toBe(200);
      expect(loginRes.body.data.user.role).toBe('admin');

      const cookie = extractSessionCookie(loginRes);
      const settingsRes = await request(app).get('/api/v1/settings').set('Cookie', cookie);
      expect(settingsRes.status).toBe(200);
      expect(settingsRes.body.data.appCurrency).toBe('BRL');

      const catCount = db
        .prepare("SELECT COUNT(*) as total FROM financial_categories WHERE user_id = 'usr_seed'")
        .get() as { total: number };
      expect(catCount.total).toBe(11);
    } finally {
      if (db.isOpen) {
        db.close();
      }
      setDatabase(null);
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('permite auto-cadastro aberto (1º admin, 2º member), cria categorias/settings e valida sessão por Cookie e Bearer', async () => {
    const app = createApp();

    const initialStatus = await request(app).get('/api/v1/auth/status');
    expect(initialStatus.status).toBe(200);
    expect(initialStatus.body.data).toEqual({
      authenticated: false,
      user: null,
      registrationMode: 'open',
    });

    // Primeiro usuário registrado em banco vazio recebe role 'admin'
    const adminSession = await createTestAdminAndLogin(app, {
      username: 'first_admin',
      email: 'first@aureon.test',
      password: 'Password123',
    });
    expect(adminSession.user.role).toBe('admin');
    expect((adminSession.user as unknown as Record<string, unknown>).password_hash).toBeUndefined();

    // Segundo usuário recebe role 'member'
    const memberSession = await registerAndLoginUser(app, {
      name: 'Second Member',
      username: 'second_member',
      email: 'second@aureon.test',
      password: 'Password123',
    });
    expect(memberSession.user.role).toBe('member');

    // Verifica que seedDefaultsForNewUser criou 11 categorias e settings para cada conta
    const db = getDatabase();
    const memberCats = db
      .prepare('SELECT COUNT(*) as total FROM financial_categories WHERE user_id = ?')
      .get(memberSession.user.id) as { total: number };
    expect(memberCats.total).toBe(11);

    const memberFallbacks = db
      .prepare(
        'SELECT fallback_key FROM financial_categories WHERE user_id = ? AND fallback_key IS NOT NULL ORDER BY fallback_key',
      )
      .all(memberSession.user.id) as Array<{ fallback_key: string }>;
    expect(memberFallbacks.map((r) => r.fallback_key)).toEqual(['expense_other', 'income_other']);

    // Cookie autentica /auth/status e /auth/me
    const authStatus = await request(app)
      .get('/api/v1/auth/status')
      .set('Cookie', memberSession.cookie);
    expect(authStatus.status).toBe(200);
    expect(authStatus.body.data.authenticated).toBe(true);
    expect(authStatus.body.data.user.id).toBe(memberSession.user.id);

    // Bearer token também autentica
    const token = decodeURIComponent(memberSession.cookie.replace(`${SESSION_COOKIE_NAME}=`, ''));
    const meBearer = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(meBearer.status).toBe(200);
    expect(meBearer.body.data.user.username).toBe('second_member');
  });

  it('suporta login case-insensitive por username/email, logout e rejeita senha curta no register', async () => {
    const app = createApp();
    await createTestAdminAndLogin(app, {
      username: 'CaseUser',
      email: 'CaseUser@Aureon.test',
      password: 'TestPassword1',
    });

    const badPassReg = await request(app).post('/api/v1/auth/register').send({
      name: 'Short Pass',
      username: 'shortpass',
      password: '12345',
    });
    expect(badPassReg.status).toBe(400);

    const loginUsername = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'caseuser', password: 'TestPassword1' });
    expect(loginUsername.status).toBe(200);

    const loginEmail = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'CASEUSER@aureon.test', password: 'TestPassword1' });
    expect(loginEmail.status).toBe(200);

    const setCookieHeader = loginEmail.headers['set-cookie']?.[0] ?? '';
    expect(setCookieHeader).toContain('HttpOnly');
    expect(setCookieHeader).toContain('SameSite=Lax');

    const logoutRes = await request(app).post('/api/v1/auth/logout');
    expect(logoutRes.status).toBe(200);
    expect(logoutRes.headers['set-cookie']?.[0]).toContain('Max-Age=0');
  });

  it('atualiza perfil (/me) e invalida sessões antigas via token_version em /change-password', async () => {
    const app = createApp();
    const session = await createTestAdminAndLogin(app, {
      username: 'pw_user',
      email: 'pw@aureon.test',
      password: 'OldPassword1',
    });

    const patchMe = await request(app)
      .patch('/api/v1/auth/me')
      .set('Cookie', session.cookie)
      .send({ name: 'Updated Name', email: 'new_pw@aureon.test' });
    expect(patchMe.status).toBe(200);
    expect(patchMe.body.data.user.name).toBe('Updated Name');
    expect(patchMe.body.data.user.email).toBe('new_pw@aureon.test');

    // Troca de senha com senha atual errada falha
    const badChange = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Cookie', session.cookie)
      .send({ currentPassword: 'WrongPassword', newPassword: 'NewPassword2' });
    expect(badChange.status).toBe(401);
    expect(badChange.body.error.code).toBe('INVALID_PASSWORD');

    // Troca de senha válida emite novo cookie e invalida o anterior
    const okChange = await request(app)
      .post('/api/v1/auth/change-password')
      .set('Cookie', session.cookie)
      .send({ currentPassword: 'OldPassword1', newPassword: 'NewPassword2' });
    expect(okChange.status).toBe(200);
    const newCookie = extractSessionCookie(okChange);
    expect(newCookie).not.toBe(session.cookie);

    const oldTokenTry = await request(app).get('/api/v1/auth/me').set('Cookie', session.cookie);
    expect(oldTokenTry.status).toBe(401);
    expect(oldTokenTry.body.error.code).toBe('INVALID_SESSION');

    const newTokenTry = await request(app).get('/api/v1/auth/me').set('Cookie', newCookie);
    expect(newTokenTry.status).toBe(200);

    // Login com senha antiga falha e com nova funciona
    const loginOld = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'pw_user', password: 'OldPassword1' });
    expect(loginOld.status).toBe(401);

    const loginNew = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'pw_user', password: 'NewPassword2' });
    expect(loginNew.status).toBe(200);
  });

  it('isola user_settings por conta e bloqueia /register quando admin altera registration_mode para admin_only', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app);
    const member = await registerAndLoginUser(app, { username: 'member_cfg' });

    // Member atualiza apenas as próprias preferências
    const updateMemberSettings = await request(app)
      .put('/api/v1/settings')
      .set('Cookie', member.cookie)
      .send({ appCurrency: 'usd', cdiAnnualRate: 12.5 });
    expect(updateMemberSettings.status).toBe(200);
    expect(updateMemberSettings.body.data).toEqual({
      appCurrency: 'USD',
      cdiAnnualRate: 12.5,
    });

    const adminSettings = await request(app).get('/api/v1/settings').set('Cookie', admin.cookie);
    expect(adminSettings.status).toBe(200);
    expect(adminSettings.body.data).toEqual({
      appCurrency: 'BRL',
      cdiAnnualRate: 14.15,
    });

    // Member não acessa /settings/system
    const memberSys = await request(app)
      .get('/api/v1/settings/system')
      .set('Cookie', member.cookie);
    expect(memberSys.status).toBe(403);
    expect(memberSys.body.error.code).toBe('ADMIN_REQUIRED');

    // Admin altera registrationMode para admin_only
    const putSys = await request(app)
      .put('/api/v1/settings/system')
      .set('Cookie', admin.cookie)
      .send({ registrationMode: 'admin_only', allowedOrigins: ['https://aureon.local'] });
    expect(putSys.status).toBe(200);
    expect(putSys.body.data).toEqual({
      registrationMode: 'admin_only',
      allowedOrigins: ['https://aureon.local'],
    });

    const regBlocked = await request(app).post('/api/v1/auth/register').send({
      name: 'Blocked',
      username: 'blocked_user',
      password: 'Password123',
    });
    expect(regBlocked.status).toBe(403);
    expect(regBlocked.body.error.code).toBe('REGISTRATION_DISABLED');
  });

  it('CRUD /api/v1/users restrito a admin com proteções de auto-desativação, último admin e cascata', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app, {
      username: 'root_admin',
      password: 'RootPassword1',
    });
    const member = await registerAndLoginUser(app, {
      username: 'regular_member',
      password: 'MemberPass1',
    });

    // Member é barrado em /users
    const listAsMember = await request(app).get('/api/v1/users').set('Cookie', member.cookie);
    expect(listAsMember.status).toBe(403);

    // Admin lista contas
    const listAsAdmin = await request(app).get('/api/v1/users').set('Cookie', admin.cookie);
    expect(listAsAdmin.status).toBe(200);
    expect(listAsAdmin.body.data.users).toHaveLength(2);

    // Admin cria usuário
    const createRes = await request(app)
      .post('/api/v1/users')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Created User',
        username: 'created_u',
        email: 'created@aureon.test',
        password: 'CreatedPass1',
        role: 'member',
      });
    expect(createRes.status).toBe(201);
    const createdUserId = createRes.body.data.user.id as string;

    // Impede desativar própria conta e rebaixar último admin
    const disableSelf = await request(app)
      .patch(`/api/v1/users/${admin.user.id}`)
      .set('Cookie', admin.cookie)
      .send({ is_active: false });
    expect(disableSelf.status).toBe(400);
    expect(disableSelf.body.error.code).toBe('CANNOT_DISABLE_SELF');

    const demoteLastAdmin = await request(app)
      .patch(`/api/v1/users/${admin.user.id}`)
      .set('Cookie', admin.cookie)
      .send({ role: 'member' });
    expect(demoteLastAdmin.status).toBe(400);
    expect(demoteLastAdmin.body.error.code).toBe('LAST_ADMIN_REQUIRED');

    // Desativar member invalida a sessão existente do member e impede novo login
    const disableMember = await request(app)
      .patch(`/api/v1/users/${member.user.id}`)
      .set('Cookie', admin.cookie)
      .send({ is_active: false });
    expect(disableMember.status).toBe(200);
    expect(disableMember.body.data.user.is_active).toBe(false);

    const memberAfterDisable = await request(app)
      .get('/api/v1/auth/me')
      .set('Cookie', member.cookie);
    expect(memberAfterDisable.status).toBe(401);

    const memberLoginDisabled = await request(app)
      .post('/api/v1/auth/login')
      .send({ identifier: 'regular_member', password: 'MemberPass1' });
    expect(memberLoginDisabled.status).toBe(403);
    expect(memberLoginDisabled.body.error.code).toBe('ACCOUNT_DISABLED');

    // Exclusão exige senha atual do admin e impede auto-exclusão
    const deleteSelf = await request(app)
      .delete(`/api/v1/users/${admin.user.id}`)
      .set('Cookie', admin.cookie)
      .send({ currentPassword: 'RootPassword1' });
    expect(deleteSelf.status).toBe(400);
    expect(deleteSelf.body.error.code).toBe('CANNOT_DELETE_SELF');

    const deleteWrongPass = await request(app)
      .delete(`/api/v1/users/${createdUserId}`)
      .set('Cookie', admin.cookie)
      .send({ currentPassword: 'WrongPassword' });
    expect(deleteWrongPass.status).toBe(401);

    const deleteOk = await request(app)
      .delete(`/api/v1/users/${createdUserId}`)
      .set('Cookie', admin.cookie)
      .send({ currentPassword: 'RootPassword1' });
    expect(deleteOk.status).toBe(200);

    const db = getDatabase();
    const orphanCats = db
      .prepare('SELECT COUNT(*) as total FROM financial_categories WHERE user_id = ?')
      .get(createdUserId) as { total: number };
    expect(orphanCats.total).toBe(0);
  });

  it('rejeita tokens JWT expirados ou adulterados', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app);

    const secret = getOrCreateJwtSecret(getDatabase());
    const expiredToken = signJwt({ sub: admin.user.id, tv: 1, role: 'admin' }, secret, -10);

    const resExpired = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`);
    expect(resExpired.status).toBe(401);
    expect(resExpired.body.error.code).toBe('INVALID_SESSION');

    const resTampered = await request(app)
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer invalid.jwt.token');
    expect(resTampered.status).toBe(401);
    expect(resTampered.body.error.code).toBe('INVALID_SESSION');
  });
});
