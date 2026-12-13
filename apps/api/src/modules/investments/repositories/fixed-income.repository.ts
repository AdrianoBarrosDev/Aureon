import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

export type FixedIncomeProductType = 'cdb' | 'lci_lca' | 'tesouro' | 'other';
export type FixedIncomeIndexer = 'cdi' | 'selic' | 'ipca' | 'prefixado';

export interface FixedIncomeInvestment {
  id: string;
  user_id?: string | null;
  name: string;
  institution: string | null;
  product_type: FixedIncomeProductType;
  indexer: FixedIncomeIndexer;
  rate_value: number;
  principal_cents: number;
  application_date: string;
  maturity_date: string | null;
  notes: string | null;
  status: 'active' | 'redeemed';
  created_at: string;
  updated_at: string;
}

export interface CreateFixedIncomeDTO {
  id?: string;
  name: string;
  institution?: string | null;
  product_type: FixedIncomeProductType;
  indexer: FixedIncomeIndexer;
  rate_value: number;
  principal_cents: number;
  application_date: string;
  maturity_date?: string | null;
  notes?: string | null;
}

const FIXED_INCOME_SELECT_COLUMNS =
  'id, user_id, name, institution, product_type, indexer, rate_value, principal_cents, application_date, maturity_date, notes, status, created_at, updated_at';

export class FixedIncomeRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(userId: string): FixedIncomeInvestment[] {
    const stmt = this.db.prepare(`
      SELECT ${FIXED_INCOME_SELECT_COLUMNS}
      FROM fixed_income_investments
      WHERE user_id = ?
      ORDER BY application_date DESC, created_at DESC
    `);
    return stmt.all(userId) as unknown as FixedIncomeInvestment[];
  }

  findById(userId: string, id: string): FixedIncomeInvestment | null {
    const stmt = this.db.prepare(`
      SELECT ${FIXED_INCOME_SELECT_COLUMNS}
      FROM fixed_income_investments
      WHERE id = ? AND user_id = ?
    `);
    const row = stmt.get(id, userId) as unknown as FixedIncomeInvestment | undefined;
    return row ?? null;
  }

  create(userId: string, dto: CreateFixedIncomeDTO): FixedIncomeInvestment {
    const id = dto.id ?? randomUUID();
    const stmt = this.db.prepare(`
      INSERT INTO fixed_income_investments (
        id, user_id, name, institution, product_type, indexer, rate_value,
        principal_cents, application_date, maturity_date, notes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id,
      userId,
      dto.name,
      dto.institution ?? null,
      dto.product_type,
      dto.indexer,
      dto.rate_value,
      dto.principal_cents,
      dto.application_date,
      dto.maturity_date ?? null,
      dto.notes ?? null,
    );

    const created = this.findById(userId, id);
    if (!created) {
      throw new Error('Falha ao criar investimento de renda fixa');
    }
    return created;
  }

  delete(userId: string, id: string): boolean {
    const stmt = this.db.prepare(`DELETE FROM fixed_income_investments WHERE id = ? AND user_id = ?`);
    const res = stmt.run(id, userId);
    return Number(res.changes) > 0;
  }

  getSetting(userId: string, key: string): string | null {
    const stmt = this.db.prepare(`SELECT value FROM user_settings WHERE user_id = ? AND key = ?`);
    const row = stmt.get(userId, key) as { value: string } | undefined;
    return row?.value ?? null;
  }

  setSetting(userId: string, key: string, value: string): void {
    const stmt = this.db.prepare(`
      INSERT INTO user_settings (user_id, key, value, updated_at)
      VALUES (?, ?, ?, datetime('now'))
      ON CONFLICT(user_id, key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
    `);
    stmt.run(userId, key, value);
  }
}
