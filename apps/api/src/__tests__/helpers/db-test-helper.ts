import { env } from '../../config/env.js';
import { prisma } from '../../database/prisma.js';

const ALLOWED_TEST_HOSTS = new Set(['localhost', '127.0.0.1']);

/**
 * Fail-closed guard preventing test resets from ever targeting a non-local or production database.
 */
export function assertSafeTestDatabase(connectionString: string = env.DATABASE_URL): void {
  if (env.NODE_ENV !== 'test' || process.env.NODE_ENV !== 'test') {
    throw new Error(
      `[SAFETY GUARD] resetTestDatabase() abortado: NODE_ENV deve ser "test" (atual: "${env.NODE_ENV}").`,
    );
  }

  if (connectionString.toLowerCase().includes('neon.tech')) {
    throw new Error(
      '[SAFETY GUARD] resetTestDatabase() abortado: recusa absoluta em operar sobre banco Neon.',
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(connectionString);
  } catch {
    throw new Error('[SAFETY GUARD] resetTestDatabase() abortado: DATABASE_URL inválida.');
  }

  const hostname = parsed.hostname.toLowerCase();
  if (!ALLOWED_TEST_HOSTS.has(hostname) || hostname.includes('neon.tech')) {
    throw new Error(
      `[SAFETY GUARD] resetTestDatabase() abortado: host "${hostname}" não é um banco local autorizado.`,
    );
  }

  const dbName = parsed.pathname.replace(/^\/+/, '');
  if (!dbName.endsWith('_test')) {
    throw new Error(
      `[SAFETY GUARD] resetTestDatabase() abortado: o banco "${dbName}" deve terminar com "_test".`,
    );
  }
}

/**
 * Truncates all application tables and restores default `system_settings`
 * so each integration test runs against a clean PostgreSQL state.
 */
export async function resetTestDatabase(): Promise<void> {
  assertSafeTestDatabase(env.DATABASE_URL);

  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
      "family_invites",
      "family_members",
      "families",
      "dividends",
      "investment_positions",
      "investment_transactions",
      "asset_prices",
      "assets",
      "cash_transactions",
      "expenses",
      "income",
      "recurring_exclusions",
      "recurring_rules",
      "credit_card_invoices",
      "credit_cards",
      "financial_categories",
      "fixed_income_investments",
      "patrimonial_snapshots",
      "user_settings",
      "system_settings",
      "users"
    CASCADE;
  `);

  await prisma.systemSetting.createMany({
    data: [
      { key: 'allowed_origins', value: '' },
      { key: 'registration_mode', value: 'open' },
    ],
    skipDuplicates: true,
  });
}
