import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

interface DefaultCategorySeed {
  name: string;
  categoryType: 'income' | 'expense';
  color: string;
  fallbackKey: 'income_other' | 'expense_other' | null;
}

const DEFAULT_CATEGORIES: readonly DefaultCategorySeed[] = [
  { name: 'Salário', categoryType: 'income', color: '#10B981', fallbackKey: null },
  { name: 'Freelance', categoryType: 'income', color: '#3B82F6', fallbackKey: null },
  { name: 'Rendimentos', categoryType: 'income', color: '#8B5CF6', fallbackKey: null },
  { name: 'Outras Receitas', categoryType: 'income', color: '#6B7280', fallbackKey: 'income_other' },
  { name: 'Moradia', categoryType: 'expense', color: '#EF4444', fallbackKey: null },
  { name: 'Alimentação', categoryType: 'expense', color: '#F59E0B', fallbackKey: null },
  { name: 'Transporte', categoryType: 'expense', color: '#3B82F6', fallbackKey: null },
  { name: 'Saúde', categoryType: 'expense', color: '#EC4899', fallbackKey: null },
  { name: 'Lazer', categoryType: 'expense', color: '#8B5CF6', fallbackKey: null },
  { name: 'Educação', categoryType: 'expense', color: '#14B8A6', fallbackKey: null },
  { name: 'Outras Despesas', categoryType: 'expense', color: '#6B7280', fallbackKey: 'expense_other' },
];

const DEFAULT_USER_SETTINGS: ReadonlyArray<readonly [string, string]> = [
  ['app_currency', 'BRL'],
  ['cdi_annual_rate', '14.15'],
];

/**
 * Seeds default financial categories and user settings for a newly created user.
 * Must be executed inside the user creation transaction.
 */
export function seedDefaultsForNewUser(db: DatabaseSync, userId: string): void {
  const insertCategoryStmt = db.prepare(`
    INSERT INTO financial_categories (id, user_id, name, category_type, color, is_default, fallback_key)
    VALUES (?, ?, ?, ?, ?, 1, ?)
  `);

  for (const cat of DEFAULT_CATEGORIES) {
    insertCategoryStmt.run(randomUUID(), userId, cat.name, cat.categoryType, cat.color, cat.fallbackKey);
  }

  const insertSettingStmt = db.prepare(`
    INSERT OR IGNORE INTO user_settings (user_id, key, value, updated_at)
    VALUES (?, ?, ?, datetime('now'))
  `);

  for (const [key, value] of DEFAULT_USER_SETTINGS) {
    insertSettingStmt.run(userId, key, value);
  }
}
