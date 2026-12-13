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

  upsertPrice(userId: string, dto: UpsertAssetPriceDTO): AssetPrice {
    const ownsAsset = this.db
      .prepare('SELECT 1 FROM assets WHERE id = ? AND user_id = ?')
      .get(dto.asset_id, userId);
    if (!ownsAsset) {
      throw new Error(`Ativo ${dto.asset_id} não pertence ao usuário`);
    }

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

    const saved = this.findByAssetAndDate(userId, dto.asset_id, dto.reference_date);
    if (!saved) {
      throw new Error(`Falha ao recuperar cotação salva para ativo ${dto.asset_id}`);
    }
    return saved;
  }

  findByAssetAndDate(userId: string, assetId: string, referenceDate: string): AssetPrice | null {
    const stmt = this.db.prepare(`
      SELECT ap.id, ap.asset_id, ap.price_cents, ap.reference_date, ap.source, ap.created_at
      FROM asset_prices ap
      INNER JOIN assets a ON a.id = ap.asset_id
      WHERE a.user_id = ? AND ap.asset_id = ? AND ap.reference_date = ?
    `);
    const result = stmt.get(userId, assetId, referenceDate) as unknown as AssetPrice | undefined;
    return result ?? null;
  }

  findLatestByAssetId(userId: string, assetId: string): AssetPrice | null {
    const stmt = this.db.prepare(`
      SELECT ap.id, ap.asset_id, ap.price_cents, ap.reference_date, ap.source, ap.created_at
      FROM asset_prices ap
      INNER JOIN assets a ON a.id = ap.asset_id
      WHERE a.user_id = ? AND ap.asset_id = ?
      ORDER BY ap.reference_date DESC, ap.created_at DESC
      LIMIT 1
    `);
    const result = stmt.get(userId, assetId) as unknown as AssetPrice | undefined;
    return result ?? null;
  }

  findLatestForAllAssets(userId: string): AssetPrice[] {
    const stmt = this.db.prepare(`
      SELECT ap.id, ap.asset_id, ap.price_cents, ap.reference_date, ap.source, ap.created_at
      FROM asset_prices ap
      INNER JOIN assets a ON a.id = ap.asset_id
      INNER JOIN (
        SELECT ap2.asset_id, MAX(ap2.reference_date) AS max_date
        FROM asset_prices ap2
        INNER JOIN assets a2 ON a2.id = ap2.asset_id
        WHERE a2.user_id = ?
        GROUP BY ap2.asset_id
      ) latest ON ap.asset_id = latest.asset_id AND ap.reference_date = latest.max_date
      WHERE a.user_id = ?
    `);
    return stmt.all(userId, userId) as unknown as AssetPrice[];
  }

  findHistoryByAssetId(userId: string, assetId: string, limit?: number): AssetPrice[] {
    if (limit !== undefined) {
      const stmt = this.db.prepare(`
        SELECT ap.id, ap.asset_id, ap.price_cents, ap.reference_date, ap.source, ap.created_at
        FROM asset_prices ap
        INNER JOIN assets a ON a.id = ap.asset_id
        WHERE a.user_id = ? AND ap.asset_id = ?
        ORDER BY ap.reference_date ASC, ap.created_at ASC
        LIMIT ?
      `);
      return stmt.all(userId, assetId, limit) as unknown as AssetPrice[];
    }

    const stmt = this.db.prepare(`
      SELECT ap.id, ap.asset_id, ap.price_cents, ap.reference_date, ap.source, ap.created_at
      FROM asset_prices ap
      INNER JOIN assets a ON a.id = ap.asset_id
      WHERE a.user_id = ? AND ap.asset_id = ?
      ORDER BY ap.reference_date ASC, ap.created_at ASC
    `);
    return stmt.all(userId, assetId) as unknown as AssetPrice[];
  }
}
