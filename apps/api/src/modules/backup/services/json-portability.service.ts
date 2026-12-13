import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { AppError } from '../../../core/errors/app-error.js';
import { getDatabase, runTransaction } from '../../../database/connection.js';
import { jsonExportSchema, type JsonExportPayload } from '../schemas/import-export.schema.js';
import type { JsonImportResult } from '../types/index.js';

interface IdMaps {
  categories: Map<string, string>;
  creditCards: Map<string, string>;
  creditCardInvoices: Map<string, string>;
  recurringRules: Map<string, string>;
  incomes: Map<string, string>;
  expenses: Map<string, string>;
  cashTransactions: Map<string, string>;
  assets: Map<string, string>;
  assetPrices: Map<string, string>;
  investmentTransactions: Map<string, string>;
  investmentPositions: Map<string, string>;
  dividends: Map<string, string>;
  fixedIncomeInvestments: Map<string, string>;
  patrimonialSnapshots: Map<string, string>;
  installmentGroups: Map<string, string>;
}

function createUuidMap(items: ReadonlyArray<{ id: string }>): Map<string, string> {
  const map = new Map<string, string>();
  for (const item of items) {
    if (!map.has(item.id)) {
      map.set(item.id, randomUUID());
    }
  }
  return map;
}

function getOrCreateUuid(map: Map<string, string>, oldId: string): string {
  const existing = map.get(oldId);
  if (existing) {
    return existing;
  }
  const created = randomUUID();
  map.set(oldId, created);
  return created;
}

function requireMappedId(map: Map<string, string>, oldId: string, context: string): string {
  const mapped = map.get(oldId);
  if (!mapped) {
    throw AppError.badRequest(
      `Referência inválida no JSON importado (${context}: '${oldId}' não encontrado).`,
      'INVALID_IMPORT_REFERENCE',
    );
  }
  return mapped;
}

function resolveOptionalMappedId(
  map: Map<string, string>,
  oldId: string | null | undefined,
  context: string,
): string | null {
  if (!oldId) {
    return null;
  }
  return requireMappedId(map, oldId, context);
}

function resolveCashReferenceId(
  referenceType: string | null | undefined,
  referenceId: string | null | undefined,
  maps: IdMaps,
): string | null {
  if (!referenceId) {
    return null;
  }

  switch (referenceType) {
    case 'income':
      return maps.incomes.get(referenceId) ?? referenceId;
    case 'expense':
      return maps.expenses.get(referenceId) ?? maps.creditCardInvoices.get(referenceId) ?? referenceId;
    case 'investment':
      return (
        maps.investmentTransactions.get(referenceId) ??
        maps.fixedIncomeInvestments.get(referenceId) ??
        referenceId
      );
    case 'dividend':
      return maps.dividends.get(referenceId) ?? referenceId;
    default:
      return referenceId;
  }
}

function ensureFallbackCategory(
  txDb: DatabaseSync,
  userId: string,
  fallbackKey: 'income_other' | 'expense_other',
): void {
  const existing = txDb
    .prepare('SELECT id FROM financial_categories WHERE user_id = ? AND fallback_key = ? LIMIT 1')
    .get(userId, fallbackKey) as { id: string } | undefined;

  if (existing) {
    return;
  }

  const categoryType = fallbackKey === 'income_other' ? 'income' : 'expense';
  const defaultName = fallbackKey === 'income_other' ? 'Outras Receitas' : 'Outras Despesas';

  const sameName = txDb
    .prepare(
      `SELECT id FROM financial_categories
       WHERE user_id = ? AND category_type = ? AND LOWER(name) = LOWER(?)
       LIMIT 1`,
    )
    .get(userId, categoryType, defaultName) as { id: string } | undefined;

  if (sameName) {
    txDb
      .prepare('UPDATE financial_categories SET is_default = 1, fallback_key = ? WHERE id = ? AND user_id = ?')
      .run(fallbackKey, sameName.id, userId);
    return;
  }

  txDb
    .prepare(
      `INSERT INTO financial_categories (id, user_id, name, category_type, color, is_default, fallback_key)
       VALUES (?, ?, ?, ?, '#6B7280', 1, ?)`,
    )
    .run(randomUUID(), userId, defaultName, categoryType, fallbackKey);
}

export class JsonPortabilityService {
  exportForUser(userId: string): JsonExportPayload {
    const db = getDatabase();

    const categories = db
      .prepare(
        `SELECT id, name, category_type, color, is_default, fallback_key, created_at
         FROM financial_categories
         WHERE user_id = ?
         ORDER BY created_at ASC`,
      )
      .all(userId);

    const creditCards = db
      .prepare(
        `SELECT id, name, brand, last_four, limit_cents, initial_balance_cents,
                closing_day, due_day, recharge_day, color, created_at, updated_at
         FROM credit_cards
         WHERE user_id = ?
         ORDER BY created_at ASC`,
      )
      .all(userId);

    const creditCardInvoices = db
      .prepare(
        `SELECT id, credit_card_id, competence_month, closing_date, due_date,
                status, paid_at, paid_amount_cents, created_at, updated_at
         FROM credit_card_invoices
         WHERE user_id = ?
         ORDER BY competence_month ASC, created_at ASC`,
      )
      .all(userId);

    const recurringRules = db
      .prepare(
        `SELECT id, kind, description, amount_cents, category_id, notes,
                frequency, day_of_month, start_date, end_date, is_active,
                credit_card_id, created_at, updated_at
         FROM recurring_rules
         WHERE user_id = ?
         ORDER BY created_at ASC`,
      )
      .all(userId);

    const recurringExclusions = db
      .prepare(
        `SELECT re.rule_id, re.occurrence_month
         FROM recurring_exclusions re
         INNER JOIN recurring_rules rr ON rr.id = re.rule_id
         WHERE rr.user_id = ?
         ORDER BY re.occurrence_month ASC`,
      )
      .all(userId);

    const incomes = db
      .prepare(
        `SELECT id, category_id, description, amount_cents, received_date, recurrence,
                recurrence_rule_id, occurrence_month, credit_card_id, notes, created_at, updated_at
         FROM income
         WHERE user_id = ?
         ORDER BY received_date ASC, created_at ASC`,
      )
      .all(userId);

    const expenses = db
      .prepare(
        `SELECT id, category_id, description, amount_cents, expense_date, due_date, payment_status,
                recurrence, recurrence_rule_id, occurrence_month, credit_card_id, invoice_month,
                installment_group_id, installment_number, installment_total, notes, created_at, updated_at
         FROM expenses
         WHERE user_id = ?
         ORDER BY expense_date ASC, created_at ASC`,
      )
      .all(userId);

    const cashTransactions = db
      .prepare(
        `SELECT id, transaction_type, amount_cents, transaction_date, description,
                reference_type, reference_id, created_at
         FROM cash_transactions
         WHERE user_id = ?
         ORDER BY transaction_date ASC, created_at ASC`,
      )
      .all(userId);

    const assets = db
      .prepare(
        `SELECT id, ticker, name, asset_type, description, created_at, updated_at
         FROM assets
         WHERE user_id = ?
         ORDER BY ticker ASC`,
      )
      .all(userId);

    const assetPrices = db
      .prepare(
        `SELECT ap.id, ap.asset_id, ap.price_cents, ap.reference_date, ap.source, ap.created_at
         FROM asset_prices ap
         INNER JOIN assets a ON a.id = ap.asset_id
         WHERE a.user_id = ?
         ORDER BY ap.reference_date ASC, ap.created_at ASC`,
      )
      .all(userId);

    const investmentTransactions = db
      .prepare(
        `SELECT id, asset_id, transaction_type, quantity, unit_price_cents, fees_cents,
                transaction_date, notes, created_at, updated_at
         FROM investment_transactions
         WHERE user_id = ?
         ORDER BY transaction_date ASC, created_at ASC`,
      )
      .all(userId);

    const investmentPositions = db
      .prepare(
        `SELECT id, asset_id, quantity, average_price_cents, total_cost_cents, realized_pnl_cents, updated_at
         FROM investment_positions
         WHERE user_id = ?
         ORDER BY asset_id ASC`,
      )
      .all(userId);

    const dividends = db
      .prepare(
        `SELECT id, asset_id, event_type, amount_per_unit_cents, quantity_reference, total_amount_cents,
                announcement_date, com_date, ex_date, payment_date, payment_status, notes, created_at, updated_at
         FROM dividends
         WHERE user_id = ?
         ORDER BY payment_date ASC, created_at ASC`,
      )
      .all(userId);

    const fixedIncomeInvestments = db
      .prepare(
        `SELECT id, name, institution, product_type, indexer, rate_value, principal_cents,
                application_date, maturity_date, notes, status, created_at, updated_at
         FROM fixed_income_investments
         WHERE user_id = ?
         ORDER BY application_date ASC, created_at ASC`,
      )
      .all(userId);

    const patrimonialSnapshots = db
      .prepare(
        `SELECT id, reference_date, cash_balance_cents, investment_value_cents,
                total_patrimony_cents, total_invested_cents, unrealized_pnl_cents,
                created_at, updated_at
         FROM patrimonial_snapshots
         WHERE user_id = ?
         ORDER BY reference_date ASC`,
      )
      .all(userId);

    const userSettingsRows = db
      .prepare('SELECT key, value FROM user_settings WHERE user_id = ? ORDER BY key ASC')
      .all(userId) as unknown as Array<{ key: string; value: string }>;

    const userSettings: Record<string, string> = {};
    for (const row of userSettingsRows) {
      userSettings[row.key] = row.value;
    }

    return jsonExportSchema.parse({
      version: '2.0',
      exportDate: new Date().toISOString(),
      appVersion: '3.0',
      data: {
        categories,
        creditCards,
        creditCardInvoices,
        recurringRules,
        recurringExclusions,
        incomes,
        expenses,
        cashTransactions,
        assets,
        assetPrices,
        investmentTransactions,
        investmentPositions,
        dividends,
        fixedIncomeInvestments,
        patrimonialSnapshots,
        userSettings,
        settings: {},
      },
    });
  }

  importForUser(userId: string, rawPayload: unknown): JsonImportResult {
    // Validate entire payload structure before any database modification
    const payload = jsonExportSchema.parse(rawPayload);
    const { data } = payload;

    const maps: IdMaps = {
      categories: createUuidMap(data.categories),
      creditCards: createUuidMap(data.creditCards),
      creditCardInvoices: createUuidMap(data.creditCardInvoices),
      recurringRules: createUuidMap(data.recurringRules),
      incomes: createUuidMap(data.incomes),
      expenses: createUuidMap(data.expenses),
      cashTransactions: createUuidMap(data.cashTransactions),
      assets: createUuidMap(data.assets),
      assetPrices: createUuidMap(data.assetPrices),
      investmentTransactions: createUuidMap(data.investmentTransactions),
      investmentPositions: createUuidMap(data.investmentPositions),
      dividends: createUuidMap(data.dividends),
      fixedIncomeInvestments: createUuidMap(data.fixedIncomeInvestments),
      patrimonialSnapshots: createUuidMap(data.patrimonialSnapshots),
      installmentGroups: new Map<string, string>(),
    };

    // Pre-validate all internal foreign key references before mutating user's data
    for (const invoice of data.creditCardInvoices) {
      requireMappedId(maps.creditCards, invoice.credit_card_id, 'creditCardInvoices.credit_card_id');
    }
    for (const rule of data.recurringRules) {
      requireMappedId(maps.categories, rule.category_id, 'recurringRules.category_id');
      resolveOptionalMappedId(maps.creditCards, rule.credit_card_id, 'recurringRules.credit_card_id');
    }
    for (const exclusion of data.recurringExclusions) {
      requireMappedId(maps.recurringRules, exclusion.rule_id, 'recurringExclusions.rule_id');
    }
    for (const income of data.incomes) {
      requireMappedId(maps.categories, income.category_id, 'incomes.category_id');
      resolveOptionalMappedId(maps.recurringRules, income.recurrence_rule_id, 'incomes.recurrence_rule_id');
      resolveOptionalMappedId(maps.creditCards, income.credit_card_id, 'incomes.credit_card_id');
    }
    for (const expense of data.expenses) {
      requireMappedId(maps.categories, expense.category_id, 'expenses.category_id');
      resolveOptionalMappedId(maps.recurringRules, expense.recurrence_rule_id, 'expenses.recurrence_rule_id');
      resolveOptionalMappedId(maps.creditCards, expense.credit_card_id, 'expenses.credit_card_id');
    }
    for (const price of data.assetPrices) {
      requireMappedId(maps.assets, price.asset_id, 'assetPrices.asset_id');
    }
    for (const tx of data.investmentTransactions) {
      requireMappedId(maps.assets, tx.asset_id, 'investmentTransactions.asset_id');
    }
    for (const pos of data.investmentPositions) {
      requireMappedId(maps.assets, pos.asset_id, 'investmentPositions.asset_id');
    }
    for (const div of data.dividends) {
      requireMappedId(maps.assets, div.asset_id, 'dividends.asset_id');
    }

    const mergedUserSettings: Record<string, string> = { ...data.userSettings };
    for (const legacyKey of ['app_currency', 'cdi_annual_rate']) {
      if (!(legacyKey in mergedUserSettings) && typeof data.settings[legacyKey] === 'string') {
        mergedUserSettings[legacyKey] = data.settings[legacyKey] as string;
      }
    }

    runTransaction((txDb) => {
      // Clear only the authenticated user's data in reverse referential-integrity order
      txDb.prepare('DELETE FROM dividends WHERE user_id = ?').run(userId);
      txDb.prepare('DELETE FROM investment_positions WHERE user_id = ?').run(userId);
      txDb.prepare('DELETE FROM investment_transactions WHERE user_id = ?').run(userId);
      txDb
        .prepare('DELETE FROM asset_prices WHERE asset_id IN (SELECT id FROM assets WHERE user_id = ?)')
        .run(userId);
      txDb.prepare('DELETE FROM assets WHERE user_id = ?').run(userId);
      txDb.prepare('DELETE FROM cash_transactions WHERE user_id = ?').run(userId);
      txDb.prepare('DELETE FROM expenses WHERE user_id = ?').run(userId);
      txDb.prepare('DELETE FROM income WHERE user_id = ?').run(userId);
      txDb
        .prepare(
          'DELETE FROM recurring_exclusions WHERE rule_id IN (SELECT id FROM recurring_rules WHERE user_id = ?)',
        )
        .run(userId);
      txDb.prepare('DELETE FROM recurring_rules WHERE user_id = ?').run(userId);
      txDb.prepare('DELETE FROM credit_card_invoices WHERE user_id = ?').run(userId);
      txDb.prepare('DELETE FROM credit_cards WHERE user_id = ?').run(userId);
      txDb.prepare('DELETE FROM financial_categories WHERE user_id = ?').run(userId);
      txDb.prepare('DELETE FROM fixed_income_investments WHERE user_id = ?').run(userId);
      txDb.prepare('DELETE FROM patrimonial_snapshots WHERE user_id = ?').run(userId);
      txDb.prepare('DELETE FROM user_settings WHERE user_id = ?').run(userId);

      // Insert in referential-integrity order with remapped UUIDs and user_id
      const insertCategory = txDb.prepare(
        `INSERT INTO financial_categories (id, user_id, name, category_type, color, is_default, fallback_key, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      const claimedFallbacks = new Set<'income_other' | 'expense_other'>();
      for (const item of data.categories) {
        let fallbackKey = item.fallback_key ?? null;
        if (!fallbackKey) {
          if (item.id === 'cat_inc_other' && item.category_type === 'income') {
            fallbackKey = 'income_other';
          } else if (item.id === 'cat_exp_other' && item.category_type === 'expense') {
            fallbackKey = 'expense_other';
          }
        }
        if (fallbackKey && claimedFallbacks.has(fallbackKey)) {
          fallbackKey = null;
        } else if (fallbackKey) {
          claimedFallbacks.add(fallbackKey);
        }

        const isDefault = fallbackKey ? 1 : item.is_default;
        insertCategory.run(
          requireMappedId(maps.categories, item.id, 'categories.id'),
          userId,
          item.name,
          item.category_type,
          item.color ?? null,
          isDefault,
          fallbackKey,
          item.created_at,
        );
      }

      ensureFallbackCategory(txDb, userId, 'income_other');
      ensureFallbackCategory(txDb, userId, 'expense_other');

      const insertCreditCard = txDb.prepare(
        `INSERT INTO credit_cards (
           id, user_id, name, brand, last_four, limit_cents, initial_balance_cents,
           closing_day, due_day, recharge_day, color, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const item of data.creditCards) {
        insertCreditCard.run(
          requireMappedId(maps.creditCards, item.id, 'creditCards.id'),
          userId,
          item.name,
          item.brand,
          item.last_four,
          item.limit_cents,
          item.initial_balance_cents,
          item.closing_day ?? null,
          item.due_day ?? null,
          item.recharge_day ?? null,
          item.color ?? '#133C2E',
          item.created_at,
          item.updated_at,
        );
      }

      const insertInvoice = txDb.prepare(
        `INSERT INTO credit_card_invoices (
           id, user_id, credit_card_id, competence_month, closing_date, due_date,
           status, paid_at, paid_amount_cents, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const item of data.creditCardInvoices) {
        insertInvoice.run(
          requireMappedId(maps.creditCardInvoices, item.id, 'creditCardInvoices.id'),
          userId,
          requireMappedId(maps.creditCards, item.credit_card_id, 'creditCardInvoices.credit_card_id'),
          item.competence_month,
          item.closing_date,
          item.due_date,
          item.status,
          item.paid_at ?? null,
          item.paid_amount_cents ?? null,
          item.created_at,
          item.updated_at,
        );
      }

      const insertRecurringRule = txDb.prepare(
        `INSERT INTO recurring_rules (
           id, user_id, kind, description, amount_cents, category_id, notes,
           frequency, day_of_month, start_date, end_date, is_active, credit_card_id,
           created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const item of data.recurringRules) {
        insertRecurringRule.run(
          requireMappedId(maps.recurringRules, item.id, 'recurringRules.id'),
          userId,
          item.kind,
          item.description,
          item.amount_cents,
          requireMappedId(maps.categories, item.category_id, 'recurringRules.category_id'),
          item.notes ?? null,
          item.frequency,
          item.day_of_month,
          item.start_date,
          item.end_date ?? null,
          item.is_active,
          resolveOptionalMappedId(maps.creditCards, item.credit_card_id, 'recurringRules.credit_card_id'),
          item.created_at,
          item.updated_at,
        );
      }

      const insertExclusion = txDb.prepare(
        `INSERT INTO recurring_exclusions (rule_id, occurrence_month) VALUES (?, ?)`,
      );
      for (const item of data.recurringExclusions) {
        insertExclusion.run(
          requireMappedId(maps.recurringRules, item.rule_id, 'recurringExclusions.rule_id'),
          item.occurrence_month,
        );
      }

      const insertIncome = txDb.prepare(
        `INSERT INTO income (
           id, user_id, category_id, description, amount_cents, received_date, recurrence,
           recurrence_rule_id, occurrence_month, credit_card_id, notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const item of data.incomes) {
        insertIncome.run(
          requireMappedId(maps.incomes, item.id, 'incomes.id'),
          userId,
          requireMappedId(maps.categories, item.category_id, 'incomes.category_id'),
          item.description,
          item.amount_cents,
          item.received_date,
          item.recurrence ?? 'none',
          resolveOptionalMappedId(maps.recurringRules, item.recurrence_rule_id, 'incomes.recurrence_rule_id'),
          item.occurrence_month ?? null,
          resolveOptionalMappedId(maps.creditCards, item.credit_card_id, 'incomes.credit_card_id'),
          item.notes ?? null,
          item.created_at,
          item.updated_at,
        );
      }

      const insertExpense = txDb.prepare(
        `INSERT INTO expenses (
           id, user_id, category_id, description, amount_cents, expense_date, due_date, payment_status,
           recurrence, recurrence_rule_id, occurrence_month, credit_card_id, invoice_month,
           installment_group_id, installment_number, installment_total, notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const item of data.expenses) {
        const remappedInstallmentGroupId = item.installment_group_id
          ? getOrCreateUuid(maps.installmentGroups, item.installment_group_id)
          : null;

        insertExpense.run(
          requireMappedId(maps.expenses, item.id, 'expenses.id'),
          userId,
          requireMappedId(maps.categories, item.category_id, 'expenses.category_id'),
          item.description,
          item.amount_cents,
          item.expense_date,
          item.due_date ?? null,
          item.payment_status,
          item.recurrence ?? 'none',
          resolveOptionalMappedId(maps.recurringRules, item.recurrence_rule_id, 'expenses.recurrence_rule_id'),
          item.occurrence_month ?? null,
          resolveOptionalMappedId(maps.creditCards, item.credit_card_id, 'expenses.credit_card_id'),
          item.invoice_month ?? null,
          remappedInstallmentGroupId,
          item.installment_number ?? null,
          item.installment_total ?? null,
          item.notes ?? null,
          item.created_at,
          item.updated_at,
        );
      }

      const insertCashTx = txDb.prepare(
        `INSERT INTO cash_transactions (
           id, user_id, transaction_type, amount_cents, transaction_date,
           description, reference_type, reference_id, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const item of data.cashTransactions) {
        insertCashTx.run(
          requireMappedId(maps.cashTransactions, item.id, 'cashTransactions.id'),
          userId,
          item.transaction_type,
          item.amount_cents,
          item.transaction_date,
          item.description,
          item.reference_type ?? null,
          resolveCashReferenceId(item.reference_type, item.reference_id, maps),
          item.created_at,
        );
      }

      const insertAsset = txDb.prepare(
        `INSERT INTO assets (id, user_id, ticker, name, asset_type, description, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const item of data.assets) {
        insertAsset.run(
          requireMappedId(maps.assets, item.id, 'assets.id'),
          userId,
          item.ticker,
          item.name,
          item.asset_type,
          item.description ?? null,
          item.created_at,
          item.updated_at,
        );
      }

      const insertAssetPrice = txDb.prepare(
        `INSERT INTO asset_prices (id, asset_id, price_cents, reference_date, source, created_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
      );
      for (const item of data.assetPrices) {
        insertAssetPrice.run(
          requireMappedId(maps.assetPrices, item.id, 'assetPrices.id'),
          requireMappedId(maps.assets, item.asset_id, 'assetPrices.asset_id'),
          item.price_cents,
          item.reference_date,
          item.source,
          item.created_at,
        );
      }

      const insertInvTx = txDb.prepare(
        `INSERT INTO investment_transactions (
           id, user_id, asset_id, transaction_type, quantity, unit_price_cents,
           fees_cents, transaction_date, notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const item of data.investmentTransactions) {
        insertInvTx.run(
          requireMappedId(maps.investmentTransactions, item.id, 'investmentTransactions.id'),
          userId,
          requireMappedId(maps.assets, item.asset_id, 'investmentTransactions.asset_id'),
          item.transaction_type,
          item.quantity,
          item.unit_price_cents,
          item.fees_cents,
          item.transaction_date,
          item.notes ?? null,
          item.created_at,
          item.updated_at,
        );
      }

      const insertInvPos = txDb.prepare(
        `INSERT INTO investment_positions (
           id, user_id, asset_id, quantity, average_price_cents, total_cost_cents,
           realized_pnl_cents, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const item of data.investmentPositions) {
        insertInvPos.run(
          requireMappedId(maps.investmentPositions, item.id, 'investmentPositions.id'),
          userId,
          requireMappedId(maps.assets, item.asset_id, 'investmentPositions.asset_id'),
          item.quantity,
          item.average_price_cents,
          item.total_cost_cents,
          item.realized_pnl_cents,
          item.updated_at,
        );
      }

      const insertDividend = txDb.prepare(
        `INSERT INTO dividends (
           id, user_id, asset_id, event_type, amount_per_unit_cents, quantity_reference,
           total_amount_cents, announcement_date, com_date, ex_date, payment_date,
           payment_status, notes, created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const item of data.dividends) {
        insertDividend.run(
          requireMappedId(maps.dividends, item.id, 'dividends.id'),
          userId,
          requireMappedId(maps.assets, item.asset_id, 'dividends.asset_id'),
          item.event_type,
          item.amount_per_unit_cents,
          item.quantity_reference,
          item.total_amount_cents,
          item.announcement_date ?? null,
          item.com_date,
          item.ex_date ?? null,
          item.payment_date,
          item.payment_status,
          item.notes ?? null,
          item.created_at,
          item.updated_at,
        );
      }

      const insertFixedIncome = txDb.prepare(
        `INSERT INTO fixed_income_investments (
           id, user_id, name, institution, product_type, indexer, rate_value,
           principal_cents, application_date, maturity_date, notes, status,
           created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const item of data.fixedIncomeInvestments) {
        insertFixedIncome.run(
          requireMappedId(maps.fixedIncomeInvestments, item.id, 'fixedIncomeInvestments.id'),
          userId,
          item.name,
          item.institution ?? null,
          item.product_type,
          item.indexer,
          item.rate_value,
          item.principal_cents,
          item.application_date,
          item.maturity_date ?? null,
          item.notes ?? null,
          item.status,
          item.created_at,
          item.updated_at,
        );
      }

      const insertSnapshot = txDb.prepare(
        `INSERT INTO patrimonial_snapshots (
           id, user_id, reference_date, cash_balance_cents, investment_value_cents,
           total_patrimony_cents, total_invested_cents, unrealized_pnl_cents,
           created_at, updated_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const item of data.patrimonialSnapshots) {
        insertSnapshot.run(
          requireMappedId(maps.patrimonialSnapshots, item.id, 'patrimonialSnapshots.id'),
          userId,
          item.reference_date,
          item.cash_balance_cents,
          item.investment_value_cents,
          item.total_patrimony_cents,
          item.total_invested_cents,
          item.unrealized_pnl_cents,
          item.created_at,
          item.updated_at,
        );
      }

      const insertUserSetting = txDb.prepare(
        `INSERT INTO user_settings (user_id, key, value, updated_at)
         VALUES (?, ?, ?, datetime('now'))
         ON CONFLICT(user_id, key) DO UPDATE SET
           value = excluded.value,
           updated_at = datetime('now')`,
      );
      for (const [key, value] of Object.entries(mergedUserSettings)) {
        insertUserSetting.run(userId, key, value);
      }

      const ensureDefaultSetting = txDb.prepare(
        `INSERT OR IGNORE INTO user_settings (user_id, key, value, updated_at)
         VALUES (?, ?, ?, datetime('now'))`,
      );
      ensureDefaultSetting.run(userId, 'app_currency', 'BRL');
      ensureDefaultSetting.run(userId, 'cdi_annual_rate', '14.15');
    });

    return {
      imported: {
        categories: data.categories.length,
        creditCards: data.creditCards.length,
        creditCardInvoices: data.creditCardInvoices.length,
        recurringRules: data.recurringRules.length,
        recurringExclusions: data.recurringExclusions.length,
        incomes: data.incomes.length,
        expenses: data.expenses.length,
        cashTransactions: data.cashTransactions.length,
        assets: data.assets.length,
        assetPrices: data.assetPrices.length,
        investmentTransactions: data.investmentTransactions.length,
        investmentPositions: data.investmentPositions.length,
        dividends: data.dividends.length,
        fixedIncomeInvestments: data.fixedIncomeInvestments.length,
        patrimonialSnapshots: data.patrimonialSnapshots.length,
        userSettings: Object.keys(mergedUserSettings).length,
      },
      importedAt: new Date().toISOString(),
    };
  }
}
