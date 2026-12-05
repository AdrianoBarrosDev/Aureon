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

export class AssetRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(filters: AssetFilterOptions = {}): Asset[] {
    const conditions: string[] = [];
    const params: string[] = [];

    if (filters.assetType) {
      conditions.push('asset_type = ?');
      params.push(filters.assetType);
    }

    if (filters.search && filters.search.trim().length > 0) {
      conditions.push('(UPPER(ticker) LIKE ? OR UPPER(name) LIKE ?)');
      const pattern = `%${filters.search.trim().toUpperCase()}%`;
      params.push(pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const stmt = this.db.prepare(`
      SELECT id, ticker, name, asset_type, description, created_at, updated_at
      FROM assets
      ${whereClause}
      ORDER BY ticker ASC
    `);
    return stmt.all(...params) as unknown as Asset[];
  }

  findById(id: string): Asset | null {
    const stmt = this.db.prepare(`
      SELECT id, ticker, name, asset_type, description, created_at, updated_at
      FROM assets
      WHERE id = ?
    `);
    const result = stmt.get(id) as unknown as Asset | undefined;
    return result ?? null;
  }

  findByTicker(ticker: string): Asset | null {
    const stmt = this.db.prepare(`
      SELECT id, ticker, name, asset_type, description, created_at, updated_at
      FROM assets
      WHERE UPPER(ticker) = UPPER(?)
    `);
    const result = stmt.get(ticker) as unknown as Asset | undefined;
    return result ?? null;
  }

  create(dto: CreateAssetDTO): Asset {
    const id = dto.id ?? randomUUID();
    const stmt = this.db.prepare(`
      INSERT INTO assets (id, ticker, name, asset_type, description)
      VALUES (?, ?, ?, ?, ?)
    `);
    stmt.run(id, dto.ticker.toUpperCase(), dto.name, dto.asset_type, dto.description ?? null);

    const created = this.findById(id);
    if (!created) {
      throw new Error(`Falha ao recuperar ativo recém-criado com id ${id}`);
    }
    return created;
  }

  update(id: string, dto: UpdateAssetDTO): Asset | null {
    const existing = this.findById(id);
    if (!existing) return null;

    const ticker = dto.ticker !== undefined ? dto.ticker.toUpperCase() : existing.ticker;
    const name = dto.name !== undefined ? dto.name : existing.name;
    const assetType = dto.asset_type !== undefined ? dto.asset_type : existing.asset_type;
    const description = dto.description !== undefined ? dto.description : existing.description;

    const stmt = this.db.prepare(`
      UPDATE assets
      SET ticker = ?, name = ?, asset_type = ?, description = ?, updated_at = datetime('now')
      WHERE id = ?
    `);
    stmt.run(ticker, name, assetType, description, id);

    return this.findById(id);
  }

  delete(id: string): boolean {
    const stmt = this.db.prepare(`
      DELETE FROM assets
      WHERE id = ?
    `);
    const info = stmt.run(id) as { changes?: number };
    return (info.changes ?? 0) > 0;
  }
}
