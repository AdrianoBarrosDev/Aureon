import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';

export type FixedIncomeProductType = 'cdb' | 'lci_lca' | 'tesouro' | 'other';
export type FixedIncomeIndexer = 'cdi' | 'selic' | 'ipca' | 'prefixado';

export interface FixedIncomeInvestment {
  id: string;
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

export class FixedIncomeRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(): FixedIncomeInvestment[] {
    const stmt = this.db.prepare(`
      SELECT id, name, institution, product_type, indexer, rate_value, principal_cents,
             application_date, maturity_date, notes, status, created_at, updated_at
      FROM fixed_income_investments
      ORDER BY application_date DESC, created_at DESC
    `);
    return stmt.all() as unknown as FixedIncomeInvestment[];
  }

  findById(id: string): FixedIncomeInvestment | null {
    const stmt = this.db.prepare(`
      SELECT id, name, institution, product_type, indexer, rate_value, principal_cents,
             application_date, maturity_date, notes, status, created_at, updated_at
      FROM fixed_income_investments
      WHERE id = ?
    `);
    const row = stmt.get(id) as unknown as FixedIncomeInvestment | undefined;
    return row ?? null;
  }

  create(dto: CreateFixedIncomeDTO): FixedIncomeInvestment {
    const id = dto.id ?? randomUUID();
    const stmt = this.db.prepare(`
      INSERT INTO fixed_income_investments (
        id, name, institution, product_type, indexer, rate_value,
        principal_cents, application_date, maturity_date, notes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id,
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

    const created = this.findById(id);
    if (!created) {
      throw new Error('Falha ao criar investimento de renda fixa');
    }
    return created;
  }

  delete(id: string): boolean {
    const stmt = this.db.prepare(`DELETE FROM fixed_income_investments WHERE id = ?`);
    const res = stmt.run(id);
    return Number(res.changes) > 0;
  }

  getSetting(key: string): string | null {
    const stmt = this.db.prepare(`SELECT value FROM settings WHERE key = ?`);
    const row = stmt.get(key) as { value: string } | undefined;
    return row?.value ?? null;
  }

  setSetting(key: string, value: string): void {
    const stmt = this.db.prepare(`
      INSERT INTO settings (key, value, updated_at)
      VALUES (?, ?, datetime('now'))
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
    `);
    stmt.run(key, value);
  }
}
