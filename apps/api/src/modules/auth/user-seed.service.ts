import { randomUUID } from 'node:crypto';
import type { DbClient } from '../../database/prisma.js';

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
export async function seedDefaultsForNewUser(db: DbClient, userId: string): Promise<void> {
  await db.financialCategory.createMany({
    data: DEFAULT_CATEGORIES.map((cat) => ({
      id: randomUUID(),
      user_id: userId,
      name: cat.name,
      category_type: cat.categoryType,
      color: cat.color,
      is_default: 1,
      fallback_key: cat.fallbackKey,
    })),
  });

  await db.userSetting.createMany({
    data: DEFAULT_USER_SETTINGS.map(([key, value]) => ({
      user_id: userId,
      key,
      value,
    })),
    skipDuplicates: true,
  });
}
