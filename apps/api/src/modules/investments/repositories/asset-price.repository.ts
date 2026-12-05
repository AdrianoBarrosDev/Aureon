import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { AssetPrice, PriceSource } from '../types/index.js';

export interface UpsertAssetPriceDTO {
  id?: string;
  asset_id: string;
  price_cents: number;
  reference_date: string;
  source?: PriceSource;
}

export class AssetPriceRepository {
  constructor(private readonly db: DatabaseSync) {}

  upsertPrice(dto: UpsertAssetPriceDTO): AssetPrice {
    const id = dto.id ?? randomUUID();
    const source: PriceSource = dto.source ?? 'manual';

    const stmt = this.db.prepare(`
      INSERT INTO asset_prices (id, asset_id, price_cents, reference_date, source)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(asset_id, reference_date) DO UPDATE SET
        price_cents = excluded.price_cents,
        source = excluded.source
    `);
    stmt.run(id, dto.asset_id, dto.price_cents, dto.reference_date, source);

    const saved = this.findByAssetAndDate(dto.asset_id, dto.reference_date);
    if (!saved) {
      throw new Error(`Falha ao recuperar cotação salva para ativo ${dto.asset_id}`);
    }
    return saved;
  }

  findByAssetAndDate(assetId: string, referenceDate: string): AssetPrice | null {
    const stmt = this.db.prepare(`
      SELECT id, asset_id, price_cents, reference_date, source, created_at
      FROM asset_prices
      WHERE asset_id = ? AND reference_date = ?
    `);
    const result = stmt.get(assetId, referenceDate) as unknown as AssetPrice | undefined;
    return result ?? null;
  }

  findLatestByAssetId(assetId: string): AssetPrice | null {
    const stmt = this.db.prepare(`
      SELECT id, asset_id, price_cents, reference_date, source, created_at
      FROM asset_prices
      WHERE asset_id = ?
      ORDER BY reference_date DESC, created_at DESC
      LIMIT 1
    `);
    const result = stmt.get(assetId) as unknown as AssetPrice | undefined;
    return result ?? null;
  }

  findLatestForAllAssets(): AssetPrice[] {
    const stmt = this.db.prepare(`
      SELECT ap.id, ap.asset_id, ap.price_cents, ap.reference_date, ap.source, ap.created_at
      FROM asset_prices ap
      INNER JOIN (
        SELECT asset_id, MAX(reference_date) AS max_date
        FROM asset_prices
        GROUP BY asset_id
      ) latest ON ap.asset_id = latest.asset_id AND ap.reference_date = latest.max_date
    `);
    return stmt.all() as unknown as AssetPrice[];
  }

  findHistoryByAssetId(assetId: string, limit?: number): AssetPrice[] {
    if (limit !== undefined) {
      const stmt = this.db.prepare(`
        SELECT id, asset_id, price_cents, reference_date, source, created_at
        FROM asset_prices
        WHERE asset_id = ?
        ORDER BY reference_date ASC, created_at ASC
        LIMIT ?
      `);
      return stmt.all(assetId, limit) as unknown as AssetPrice[];
    }

    const stmt = this.db.prepare(`
      SELECT id, asset_id, price_cents, reference_date, source, created_at
      FROM asset_prices
      WHERE asset_id = ?
      ORDER BY reference_date ASC, created_at ASC
    `);
    return stmt.all(assetId) as unknown as AssetPrice[];
  }
}
