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

export class InvestmentPositionRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(): InvestmentPosition[] {
    const stmt = this.db.prepare(`
      SELECT id, asset_id, quantity, average_price_cents, total_cost_cents, realized_pnl_cents, updated_at
      FROM investment_positions
    `);
    return stmt.all() as unknown as InvestmentPosition[];
  }

  findOpenPositions(): InvestmentPosition[] {
    const stmt = this.db.prepare(`
      SELECT id, asset_id, quantity, average_price_cents, total_cost_cents, realized_pnl_cents, updated_at
      FROM investment_positions
      WHERE quantity > 0
    `);
    return stmt.all() as unknown as InvestmentPosition[];
  }

  findByAssetId(assetId: string): InvestmentPosition | null {
    const stmt = this.db.prepare(`
      SELECT id, asset_id, quantity, average_price_cents, total_cost_cents, realized_pnl_cents, updated_at
      FROM investment_positions
      WHERE asset_id = ?
    `);
    const result = stmt.get(assetId) as unknown as InvestmentPosition | undefined;
    return result ?? null;
  }

  upsertPosition(dto: UpsertPositionDTO): InvestmentPosition {
    const id = dto.id ?? randomUUID();

    const stmt = this.db.prepare(`
      INSERT INTO investment_positions (
        id, asset_id, quantity, average_price_cents, total_cost_cents, realized_pnl_cents, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
      ON CONFLICT(asset_id) DO UPDATE SET
        quantity = excluded.quantity,
        average_price_cents = excluded.average_price_cents,
        total_cost_cents = excluded.total_cost_cents,
        realized_pnl_cents = excluded.realized_pnl_cents,
        updated_at = datetime('now')
    `);
    stmt.run(
      id,
      dto.asset_id,
      dto.quantity,
      dto.average_price_cents,
      dto.total_cost_cents,
      dto.realized_pnl_cents,
    );

    const saved = this.findByAssetId(dto.asset_id);
    if (!saved) {
      throw new Error(`Falha ao recuperar posição salva para ativo ${dto.asset_id}`);
    }
    return saved;
  }

  deleteByAssetId(assetId: string): boolean {
    const stmt = this.db.prepare(`
      DELETE FROM investment_positions
      WHERE asset_id = ?
    `);
    const info = stmt.run(assetId) as { changes?: number };
    return (info.changes ?? 0) > 0;
  }
}
