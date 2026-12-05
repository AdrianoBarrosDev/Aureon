import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { PatrimonialSnapshot } from '../types/index.js';

export interface UpsertSnapshotDTO {
  id?: string;
  reference_date: string;
  cash_balance_cents: number;
  investment_value_cents: number;
  total_patrimony_cents: number;
  total_invested_cents: number;
  unrealized_pnl_cents: number;
}

export class SnapshotRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(): PatrimonialSnapshot[] {
    const stmt = this.db.prepare(`
      SELECT id, reference_date, cash_balance_cents, investment_value_cents,
             total_patrimony_cents, total_invested_cents, unrealized_pnl_cents,
             created_at, updated_at
      FROM patrimonial_snapshots
      ORDER BY reference_date ASC
    `);
    return stmt.all() as unknown as PatrimonialSnapshot[];
  }

  findByDate(referenceDate: string): PatrimonialSnapshot | null {
    const stmt = this.db.prepare(`
      SELECT id, reference_date, cash_balance_cents, investment_value_cents,
             total_patrimony_cents, total_invested_cents, unrealized_pnl_cents,
             created_at, updated_at
      FROM patrimonial_snapshots
      WHERE reference_date = ?
    `);
    const row = stmt.get(referenceDate) as unknown as PatrimonialSnapshot | undefined;
    return row ?? null;
  }

  findLatest(): PatrimonialSnapshot | null {
    const stmt = this.db.prepare(`
      SELECT id, reference_date, cash_balance_cents, investment_value_cents,
             total_patrimony_cents, total_invested_cents, unrealized_pnl_cents,
             created_at, updated_at
      FROM patrimonial_snapshots
      ORDER BY reference_date DESC
      LIMIT 1
    `);
    const row = stmt.get() as unknown as PatrimonialSnapshot | undefined;
    return row ?? null;
  }

  findByPeriod(startDate?: string, endDate?: string): PatrimonialSnapshot[] {
    const conditions: string[] = [];
    const params: string[] = [];

    if (startDate) {
      conditions.push('reference_date >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('reference_date <= ?');
      params.push(endDate);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const stmt = this.db.prepare(`
      SELECT id, reference_date, cash_balance_cents, investment_value_cents,
             total_patrimony_cents, total_invested_cents, unrealized_pnl_cents,
             created_at, updated_at
      FROM patrimonial_snapshots
      ${whereClause}
      ORDER BY reference_date ASC
    `);

    return stmt.all(...params) as unknown as PatrimonialSnapshot[];
  }

  upsert(dto: UpsertSnapshotDTO): PatrimonialSnapshot {
    const id = dto.id ?? randomUUID();
    const stmt = this.db.prepare(`
      INSERT INTO patrimonial_snapshots (
        id, reference_date, cash_balance_cents, investment_value_cents,
        total_patrimony_cents, total_invested_cents, unrealized_pnl_cents
      )
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(reference_date) DO UPDATE SET
        cash_balance_cents = excluded.cash_balance_cents,
        investment_value_cents = excluded.investment_value_cents,
        total_patrimony_cents = excluded.total_patrimony_cents,
        total_invested_cents = excluded.total_invested_cents,
        unrealized_pnl_cents = excluded.unrealized_pnl_cents,
        updated_at = datetime('now')
    `);

    stmt.run(
      id,
      dto.reference_date,
      dto.cash_balance_cents,
      dto.investment_value_cents,
      dto.total_patrimony_cents,
      dto.total_invested_cents,
      dto.unrealized_pnl_cents,
    );

    const saved = this.findByDate(dto.reference_date);
    if (!saved) {
      throw new Error(`Failed to persist patrimonial snapshot for ${dto.reference_date}`);
    }
    return saved;
  }
}
