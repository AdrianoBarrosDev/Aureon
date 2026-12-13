import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { Asset, AssetType } from '../types/index.js';

export interface CreateAssetDTO {
  id?: string;
  ticker: string;
  name: string;
  asset_type: AssetType;
  description?: string | null;
}

export interface UpdateAssetDTO {
  ticker?: string;
  name?: string;
  asset_type?: AssetType;
  description?: string | null;
}

export interface AssetFilterOptions {
  assetType?: AssetType;
  search?: string;
}

const ASSET_SELECT_COLUMNS =
  'id, user_id, ticker, name, asset_type, description, created_at, updated_at';

export class AssetRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(userId: string, filters: AssetFilterOptions = {}): Asset[] {
    const conditions: string[] = ['user_id = ?'];
    const params: string[] = [userId];

    if (filters.assetType) {
      conditions.push('asset_type = ?');
      params.push(filters.assetType);
    }

    if (filters.search && filters.search.trim().length > 0) {
      conditions.push('(UPPER(ticker) LIKE ? OR UPPER(name) LIKE ?)');
      const pattern = `%${filters.search.trim().toUpperCase()}%`;
      params.push(pattern, pattern);
    }

    const stmt = this.db.prepare(`
      SELECT ${ASSET_SELECT_COLUMNS}
      FROM assets
      WHERE ${conditions.join(' AND ')}
      ORDER BY ticker ASC
    `);
    return stmt.all(...params) as unknown as Asset[];
  }

  findById(userId: string, id: string): Asset | null {
    const stmt = this.db.prepare(`
      SELECT ${ASSET_SELECT_COLUMNS}
      FROM assets
      WHERE id = ? AND user_id = ?
    `);
    const result = stmt.get(id, userId) as unknown as Asset | undefined;
    return result ?? null;
  }

  findByTicker(userId: string, ticker: string): Asset | null {
    const stmt = this.db.prepare(`
      SELECT ${ASSET_SELECT_COLUMNS}
      FROM assets
      WHERE user_id = ? AND UPPER(ticker) = UPPER(?)
    `);
    const result = stmt.get(userId, ticker) as unknown as Asset | undefined;
    return result ?? null;
  }

  create(userId: string, dto: CreateAssetDTO): Asset {
    const id = dto.id ?? randomUUID();
    const stmt = this.db.prepare(`
      INSERT INTO assets (id, user_id, ticker, name, asset_type, description)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    stmt.run(id, userId, dto.ticker.toUpperCase(), dto.name, dto.asset_type, dto.description ?? null);

    const created = this.findById(userId, id);
    if (!created) {
      throw new Error(`Falha ao recuperar ativo recém-criado com id ${id}`);
    }
    return created;
  }

  update(userId: string, id: string, dto: UpdateAssetDTO): Asset | null {
    const existing = this.findById(userId, id);
    if (!existing) return null;

    const ticker = dto.ticker !== undefined ? dto.ticker.toUpperCase() : existing.ticker;
    const name = dto.name !== undefined ? dto.name : existing.name;
    const assetType = dto.asset_type !== undefined ? dto.asset_type : existing.asset_type;
    const description = dto.description !== undefined ? dto.description : existing.description;

    const stmt = this.db.prepare(`
      UPDATE assets
      SET ticker = ?, name = ?, asset_type = ?, description = ?, updated_at = datetime('now')
      WHERE id = ? AND user_id = ?
    `);
    stmt.run(ticker, name, assetType, description, id, userId);

    return this.findById(userId, id);
  }

  delete(userId: string, id: string): boolean {
    const stmt = this.db.prepare(`
      DELETE FROM assets
      WHERE id = ? AND user_id = ?
    `);
    const info = stmt.run(id, userId) as { changes?: number };
    return (info.changes ?? 0) > 0;
  }
}
