import { prisma } from '../../database/prisma.js';

/**
 * Truncates all application tables and restores default `system_settings`
 * so each integration test runs against a clean PostgreSQL state.
 */
export async function resetTestDatabase(): Promise<void> {
  await prisma.$executeRawUnsafe(`
    TRUNCATE TABLE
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
