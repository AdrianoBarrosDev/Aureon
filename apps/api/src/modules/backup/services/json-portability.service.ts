import { getDatabase, runTransaction } from '../../../database/connection.js';
import { jsonExportSchema, type JsonExportPayload } from '../schemas/import-export.schema.js';
import type { JsonImportResult } from '../types/index.js';

export class JsonPortabilityService {
  exportAll(): JsonExportPayload {
    const db = getDatabase();

    const categories = db
      .prepare('SELECT id, name, category_type, color, created_at FROM financial_categories ORDER BY created_at ASC')
      .all();

    const incomes = db
      .prepare(
        'SELECT id, category_id, description, amount_cents, received_date, recurrence, notes, created_at, updated_at FROM income ORDER BY received_date ASC, created_at ASC',
      )
      .all();

    const expenses = db
      .prepare(
        'SELECT id, category_id, description, amount_cents, expense_date, due_date, payment_status, recurrence, notes, created_at, updated_at FROM expenses ORDER BY expense_date ASC, created_at ASC',
      )
      .all();

    const cashTransactions = db
      .prepare(
        'SELECT id, transaction_type, amount_cents, transaction_date, description, reference_type, reference_id, created_at FROM cash_transactions ORDER BY transaction_date ASC, created_at ASC',
      )
      .all();

    const assets = db
      .prepare(
        'SELECT id, ticker, name, asset_type, description, created_at, updated_at FROM assets ORDER BY ticker ASC',
      )
      .all();

    const assetPrices = db
      .prepare(
        'SELECT id, asset_id, price_cents, reference_date, source, created_at FROM asset_prices ORDER BY reference_date ASC, created_at ASC',
      )
      .all();

    const investmentTransactions = db
      .prepare(
        'SELECT id, asset_id, transaction_type, quantity, unit_price_cents, fees_cents, transaction_date, notes, created_at, updated_at FROM investment_transactions ORDER BY transaction_date ASC, created_at ASC',
      )
      .all();

    const investmentPositions = db
      .prepare(
        'SELECT id, asset_id, quantity, average_price_cents, total_cost_cents, realized_pnl_cents, updated_at FROM investment_positions ORDER BY asset_id ASC',
      )
      .all();

    const dividends = db
      .prepare(
        'SELECT id, asset_id, event_type, amount_per_unit_cents, quantity_reference, total_amount_cents, announcement_date, com_date, ex_date, payment_date, payment_status, notes, created_at, updated_at FROM dividends ORDER BY payment_date ASC, created_at ASC',
      )
      .all();

    const patrimonialSnapshots = db
      .prepare(
        'SELECT id, reference_date, cash_balance_cents, investment_value_cents, total_patrimony_cents, total_invested_cents, unrealized_pnl_cents, created_at, updated_at FROM patrimonial_snapshots ORDER BY reference_date ASC',
      )
      .all();

    return jsonExportSchema.parse({
      version: '1.0',
      exportDate: new Date().toISOString(),
      appVersion: '3.0',
      data: {
        categories,
        incomes,
        expenses,
        cashTransactions,
        assets,
        assetPrices,
        investmentTransactions,
        investmentPositions,
        dividends,
        patrimonialSnapshots,
        settings: {},
      },
    });
  }

  importAll(rawPayload: unknown): JsonImportResult {
    // Validate entire payload before any database modification
    const payload = jsonExportSchema.parse(rawPayload);
    const { data } = payload;

    runTransaction((txDb) => {
      // Clear tables in reverse referential-integrity order
      txDb.exec('DELETE FROM dividends;');
      txDb.exec('DELETE FROM investment_positions;');
      txDb.exec('DELETE FROM investment_transactions;');
      txDb.exec('DELETE FROM asset_prices;');
      txDb.exec('DELETE FROM assets;');
      txDb.exec('DELETE FROM cash_transactions;');
      txDb.exec('DELETE FROM expenses;');
      txDb.exec('DELETE FROM income;');
      txDb.exec('DELETE FROM financial_categories;');
      txDb.exec('DELETE FROM patrimonial_snapshots;');

      // Insert tables in referential-integrity order
      const insertCategory = txDb.prepare(
        'INSERT INTO financial_categories (id, name, category_type, color, created_at) VALUES (?, ?, ?, ?, ?)',
      );
      for (const item of data.categories) {
        insertCategory.run(item.id, item.name, item.category_type, item.color ?? null, item.created_at);
      }

      const insertIncome = txDb.prepare(
        'INSERT INTO income (id, category_id, description, amount_cents, received_date, recurrence, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      );
      for (const item of data.incomes) {
        insertIncome.run(
          item.id,
          item.category_id,
          item.description,
          item.amount_cents,
          item.received_date,
          item.recurrence ?? 'none',
          item.notes ?? null,
          item.created_at,
          item.updated_at,
        );
      }

      const insertExpense = txDb.prepare(
        'INSERT INTO expenses (id, category_id, description, amount_cents, expense_date, due_date, payment_status, recurrence, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      );
      for (const item of data.expenses) {
        insertExpense.run(
          item.id,
          item.category_id,
          item.description,
          item.amount_cents,
          item.expense_date,
          item.due_date ?? null,
          item.payment_status,
          item.recurrence ?? 'none',
          item.notes ?? null,
          item.created_at,
          item.updated_at,
        );
      }

      const insertCashTx = txDb.prepare(
        'INSERT INTO cash_transactions (id, transaction_type, amount_cents, transaction_date, description, reference_type, reference_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      );
      for (const item of data.cashTransactions) {
        insertCashTx.run(
          item.id,
          item.transaction_type,
          item.amount_cents,
          item.transaction_date,
          item.description,
          item.reference_type ?? null,
          item.reference_id ?? null,
          item.created_at,
        );
      }

      const insertAsset = txDb.prepare(
        'INSERT INTO assets (id, ticker, name, asset_type, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      );
      for (const item of data.assets) {
        insertAsset.run(
          item.id,
          item.ticker,
          item.name,
          item.asset_type,
          item.description ?? null,
          item.created_at,
          item.updated_at,
        );
      }

      const insertAssetPrice = txDb.prepare(
        'INSERT INTO asset_prices (id, asset_id, price_cents, reference_date, source, created_at) VALUES (?, ?, ?, ?, ?, ?)',
      );
      for (const item of data.assetPrices) {
        insertAssetPrice.run(
          item.id,
          item.asset_id,
          item.price_cents,
          item.reference_date,
          item.source,
          item.created_at,
        );
      }

      const insertInvTx = txDb.prepare(
        'INSERT INTO investment_transactions (id, asset_id, transaction_type, quantity, unit_price_cents, fees_cents, transaction_date, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      );
      for (const item of data.investmentTransactions) {
        insertInvTx.run(
          item.id,
          item.asset_id,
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
        'INSERT INTO investment_positions (id, asset_id, quantity, average_price_cents, total_cost_cents, realized_pnl_cents, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      );
      for (const item of data.investmentPositions) {
        insertInvPos.run(
          item.id,
          item.asset_id,
          item.quantity,
          item.average_price_cents,
          item.total_cost_cents,
          item.realized_pnl_cents,
          item.updated_at,
        );
      }

      const insertDividend = txDb.prepare(
        'INSERT INTO dividends (id, asset_id, event_type, amount_per_unit_cents, quantity_reference, total_amount_cents, announcement_date, com_date, ex_date, payment_date, payment_status, notes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      );
      for (const item of data.dividends) {
        insertDividend.run(
          item.id,
          item.asset_id,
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

      const insertSnapshot = txDb.prepare(
        'INSERT INTO patrimonial_snapshots (id, reference_date, cash_balance_cents, investment_value_cents, total_patrimony_cents, total_invested_cents, unrealized_pnl_cents, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      );
      for (const item of data.patrimonialSnapshots) {
        insertSnapshot.run(
          item.id,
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
    });

    return {
      imported: {
        categories: data.categories.length,
        incomes: data.incomes.length,
        expenses: data.expenses.length,
        cashTransactions: data.cashTransactions.length,
        assets: data.assets.length,
        assetPrices: data.assetPrices.length,
        investmentTransactions: data.investmentTransactions.length,
        investmentPositions: data.investmentPositions.length,
        dividends: data.dividends.length,
        patrimonialSnapshots: data.patrimonialSnapshots.length,
      },
      importedAt: new Date().toISOString(),
    };
  }
}
