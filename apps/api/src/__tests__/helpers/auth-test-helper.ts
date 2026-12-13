import type { Application } from 'express';
import request from 'supertest';
import { expect } from 'vitest';
import { SESSION_COOKIE_NAME } from '../../modules/auth/crypto.utils.js';
import type { UserPublic } from '../../modules/auth/types/index.js';

export interface AuthTestSession {
  user: UserPublic;
  cookie: string;
}

export function extractSessionCookie(res: request.Response): string {
  const setCookie = res.headers['set-cookie'];
  const list = Array.isArray(setCookie) ? setCookie : setCookie ? [setCookie] : [];
  for (const raw of list) {
    const firstPart = raw.split(';')[0]?.trim();
    if (firstPart && firstPart.startsWith(`${SESSION_COOKIE_NAME}=`)) {
      return firstPart;
    }
  }
  throw new Error('Session cookie was not returned in Set-Cookie header');
}

export async function registerAndLoginUser(
  app: Application,
  overrides?: Partial<{
    name: string;
    username: string;
    email: string | null;
    password: string;
  }>,
): Promise<AuthTestSession> {
  const suffix = Math.random().toString(36).slice(2, 8);
  const payload = {
    name: overrides?.name ?? `User ${suffix}`,
    username: overrides?.username ?? `user_${suffix}`,
    email: overrides?.email !== undefined ? overrides.email : `user_${suffix}@aureon.test`,
    password: overrides?.password ?? 'Secret123',
  };

  const res = await request(app).post('/api/v1/auth/register').send(payload);
  expect(res.status).toBe(201);
  expect(res.body.success).toBe(true);

  return {
    user: res.body.data.user as UserPublic,
    cookie: extractSessionCookie(res),
  };
}

export async function createTestAdminAndLogin(
  app: Application,
  overrides?: Partial<{
    name: string;
    username: string;
    email: string | null;
    password: string;
  }>,
): Promise<AuthTestSession> {
  const session = await registerAndLoginUser(app, {
    name: overrides?.name ?? 'Admin Test',
    username: overrides?.username ?? 'admin_test',
    email: overrides?.email !== undefined ? overrides.email : 'admin@aureon.test',
    password: overrides?.password ?? 'AdminSecret123',
  });
  expect(session.user.role).toBe('admin');
  return session;
}

export async function loginTestUser(
  app: Application,
  identifier: string,
  password: string,
): Promise<AuthTestSession> {
  const res = await request(app).post('/api/v1/auth/login').send({ identifier, password });
  expect(res.status).toBe(200);
  expect(res.body.success).toBe(true);

  return {
    user: res.body.data.user as UserPublic,
    cookie: extractSessionCookie(res),
  };
}
