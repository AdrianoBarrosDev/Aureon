import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { InvestmentPosition } from '../types/index.js';

export interface UpsertPositionDTO {
  id?: string;
  asset_id: string;
  quantity: number;
  average_price_cents: number;
  total_cost_cents: number;
  realized_pnl_cents: number;
}

const POSITION_SELECT_COLUMNS =
  'id, user_id, asset_id, quantity, average_price_cents, total_cost_cents, realized_pnl_cents, updated_at';

export class InvestmentPositionRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(userId: string): InvestmentPosition[] {
    const stmt = this.db.prepare(`
      SELECT ${POSITION_SELECT_COLUMNS}
      FROM investment_positions
      WHERE user_id = ?
    `);
    return stmt.all(userId) as unknown as InvestmentPosition[];
  }

  findOpenPositions(userId: string): InvestmentPosition[] {
    const stmt = this.db.prepare(`
      SELECT ${POSITION_SELECT_COLUMNS}
      FROM investment_positions
      WHERE user_id = ? AND quantity > 0
    `);
    return stmt.all(userId) as unknown as InvestmentPosition[];
  }

  findByAssetId(userId: string, assetId: string): InvestmentPosition | null {
    const stmt = this.db.prepare(`
      SELECT ${POSITION_SELECT_COLUMNS}
      FROM investment_positions
      WHERE user_id = ? AND asset_id = ?
    `);
    const result = stmt.get(userId, assetId) as unknown as InvestmentPosition | undefined;
    return result ?? null;
  }

  upsertPosition(userId: string, dto: UpsertPositionDTO): InvestmentPosition {
    const id = dto.id ?? randomUUID();

    const stmt = this.db.prepare(`
      INSERT INTO investment_positions (
        id, user_id, asset_id, quantity, average_price_cents, total_cost_cents, realized_pnl_cents, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(user_id, asset_id) DO UPDATE SET
        quantity = excluded.quantity,
        average_price_cents = excluded.average_price_cents,
        total_cost_cents = excluded.total_cost_cents,
        realized_pnl_cents = excluded.realized_pnl_cents,
        updated_at = datetime('now')
    `);
    stmt.run(
      id,
      userId,
      dto.asset_id,
      dto.quantity,
      dto.average_price_cents,
      dto.total_cost_cents,
      dto.realized_pnl_cents,
    );

    const saved = this.findByAssetId(userId, dto.asset_id);
    if (!saved) {
      throw new Error(`Falha ao recuperar posição salva para ativo ${dto.asset_id}`);
    }
    return saved;
  }

  deleteByAssetId(userId: string, assetId: string): boolean {
    const stmt = this.db.prepare(`
      DELETE FROM investment_positions
      WHERE user_id = ? AND asset_id = ?
    `);
    const info = stmt.run(userId, assetId) as { changes?: number };
    return (info.changes ?? 0) > 0;
  }
}
