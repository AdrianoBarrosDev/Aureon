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

const SNAPSHOT_SELECT_COLUMNS =
  'id, user_id, reference_date, cash_balance_cents, investment_value_cents, total_patrimony_cents, total_invested_cents, unrealized_pnl_cents, created_at, updated_at';

export class SnapshotRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(userId: string): PatrimonialSnapshot[] {
    const stmt = this.db.prepare(`
      SELECT ${SNAPSHOT_SELECT_COLUMNS}
      FROM patrimonial_snapshots
      WHERE user_id = ?
      ORDER BY reference_date ASC
    `);
    return stmt.all(userId) as unknown as PatrimonialSnapshot[];
  }

  findByDate(userId: string, referenceDate: string): PatrimonialSnapshot | null {
    const stmt = this.db.prepare(`
      SELECT ${SNAPSHOT_SELECT_COLUMNS}
      FROM patrimonial_snapshots
      WHERE user_id = ? AND reference_date = ?
    `);
    const row = stmt.get(userId, referenceDate) as unknown as PatrimonialSnapshot | undefined;
    return row ?? null;
  }

  findLatest(userId: string): PatrimonialSnapshot | null {
    const stmt = this.db.prepare(`
      SELECT ${SNAPSHOT_SELECT_COLUMNS}
      FROM patrimonial_snapshots
      WHERE user_id = ?
      ORDER BY reference_date DESC
      LIMIT 1
    `);
    const row = stmt.get(userId) as unknown as PatrimonialSnapshot | undefined;
    return row ?? null;
  }

  findByPeriod(userId: string, startDate?: string, endDate?: string): PatrimonialSnapshot[] {
    const conditions: string[] = ['user_id = ?'];
    const params: string[] = [userId];

    if (startDate) {
      conditions.push('reference_date >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('reference_date <= ?');
      params.push(endDate);
    }

    const stmt = this.db.prepare(`
      SELECT ${SNAPSHOT_SELECT_COLUMNS}
      FROM patrimonial_snapshots
      WHERE ${conditions.join(' AND ')}
      ORDER BY reference_date ASC
    `);

    return stmt.all(...params) as unknown as PatrimonialSnapshot[];
  }

  upsert(userId: string, dto: UpsertSnapshotDTO): PatrimonialSnapshot {
    const id = dto.id ?? randomUUID();
    const stmt = this.db.prepare(`
      INSERT INTO patrimonial_snapshots (
        id, user_id, reference_date, cash_balance_cents, investment_value_cents,
        total_patrimony_cents, total_invested_cents, unrealized_pnl_cents
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, reference_date) DO UPDATE SET
        cash_balance_cents = excluded.cash_balance_cents,
        investment_value_cents = excluded.investment_value_cents,
        total_patrimony_cents = excluded.total_patrimony_cents,
        total_invested_cents = excluded.total_invested_cents,
        unrealized_pnl_cents = excluded.unrealized_pnl_cents,
        updated_at = datetime('now')
    `);

    stmt.run(
      id,
      userId,
      dto.reference_date,
      dto.cash_balance_cents,
      dto.investment_value_cents,
      dto.total_patrimony_cents,
      dto.total_invested_cents,
      dto.unrealized_pnl_cents,
    );

    const saved = this.findByDate(userId, dto.reference_date);
    if (!saved) {
      throw new Error(`Failed to persist patrimonial snapshot for ${dto.reference_date}`);
    }
    return saved;
  }
}
