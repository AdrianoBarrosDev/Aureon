import { beforeEach, describe, expect, it } from 'vitest';
import {
  checkDatabaseIntegrity,
  prisma,
  runTransaction,
  shouldUseNeonAdapter,
} from '../prisma.js';
import {
  assertSafeTestDatabase,
  resetTestDatabase,
} from '../../__tests__/helpers/db-test-helper.js';

describe('Prisma PostgreSQL Adapter & Transactions', () => {
  describe('assertSafeTestDatabase (unit)', () => {
    it('aceita banco local *_test e bloqueia Neon ou banco sem sufixo _test', () => {
      expect(() =>
        assertSafeTestDatabase('postgresql://aureon:aureon@localhost:5433/aureon_test?schema=public'),
      ).not.toThrow();
      expect(() =>
        assertSafeTestDatabase('postgresql://aureon:aureon@127.0.0.1:5433/my_test'),
      ).not.toThrow();
      expect(() =>
        assertSafeTestDatabase('postgresql://u:p@ep-cool.us-east-2.aws.neon.tech/neondb_test'),
      ).toThrow(/Neon/i);
      expect(() =>
        assertSafeTestDatabase('postgresql://aureon:aureon@localhost:5433/aureon?schema=public'),
      ).toThrow(/_test/i);
      expect(() =>
        assertSafeTestDatabase('postgresql://aureon:aureon@db.internal:5432/aureon_test'),
      ).toThrow(/host/i);
    });
  });

  describe('shouldUseNeonAdapter (unit)', () => {
    it('seleciona Neon automaticamente para URLs *.neon.tech e PG para bancos locais', () => {
      expect(
        shouldUseNeonAdapter('postgresql://u:p@ep-cool-pooler.us-east-2.aws.neon.tech/neondb', 'auto'),
      ).toBe(true);
      expect(
        shouldUseNeonAdapter('postgresql://aureon:aureon@localhost:5433/aureon', 'auto'),
      ).toBe(false);
      expect(
        shouldUseNeonAdapter('postgresql://aureon:aureon@127.0.0.1:5432/aureon', 'auto'),
      ).toBe(false);
      expect(
        shouldUseNeonAdapter('postgresql://aureon:aureon@localhost:5433/aureon', 'neon'),
      ).toBe(true);
      expect(
        shouldUseNeonAdapter('postgresql://u:p@ep-cool.us-east-2.aws.neon.tech/neondb', 'pg'),
      ).toBe(false);
    });
  });

  describe('PostgreSQL integration', () => {
    beforeEach(async () => {
      await resetTestDatabase();
    });

    it('verifica saúde do banco via SELECT 1', async () => {
      const integrity = await checkDatabaseIntegrity();
      expect(integrity.ok).toBe(true);
    });

    it('executa transações com commit e rollback em caso de erro', async () => {
      await runTransaction(async (tx) => {
        await tx.systemSetting.upsert({
          where: { key: 'tx_test_commit' },
          create: { key: 'tx_test_commit', value: 'ok' },
          update: { value: 'ok' },
        });
      });

      await expect(
        runTransaction(async (tx) => {
          await tx.systemSetting.upsert({
            where: { key: 'tx_test_rollback' },
            create: { key: 'tx_test_rollback', value: 'should_not_persist' },
            update: { value: 'should_not_persist' },
          });
          throw new Error('Falha simulada');
        }),
      ).rejects.toThrow('Falha simulada');

      const committed = await prisma.systemSetting.findUnique({ where: { key: 'tx_test_commit' } });
      const rolledBack = await prisma.systemSetting.findUnique({
        where: { key: 'tx_test_rollback' },
      });
      expect(committed?.value).toBe('ok');
      expect(rolledBack).toBeNull();
    });

    it('permite mesmo ticker e mesma data de snapshot para usuários distintos', async () => {
      await prisma.user.createMany({
        data: [
          { id: 'u1', name: 'User 1', username: 'user1', password_hash: 'hash', role: 'admin' },
          { id: 'u2', name: 'User 2', username: 'user2', password_hash: 'hash', role: 'member' },
        ],
      });

      await prisma.asset.createMany({
        data: [
          { id: 'a1', user_id: 'u1', ticker: 'PETR4', name: 'Petrobras', asset_type: 'stock' },
          { id: 'a2', user_id: 'u2', ticker: 'PETR4', name: 'Petrobras', asset_type: 'stock' },
        ],
      });

      await prisma.patrimonialSnapshot.createMany({
        data: [
          { id: 's1', user_id: 'u1', reference_date: '2026-01-01' },
          { id: 's2', user_id: 'u2', reference_date: '2026-01-01' },
        ],
      });

      expect(await prisma.asset.count({ where: { ticker: 'PETR4' } })).toBe(2);
      expect(await prisma.patrimonialSnapshot.count({ where: { reference_date: '2026-01-01' } })).toBe(
        2,
      );
    });
  });
});
