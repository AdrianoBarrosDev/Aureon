import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type {
  InvestmentTransaction,
  InvestmentTransactionType,
  InvestmentTransactionWithAsset,
} from '../types/index.js';

export interface CreateInvestmentTransactionDTO {
  id?: string;
  asset_id: string;
  transaction_type: InvestmentTransactionType;
  quantity: number;
  unit_price_cents: number;
  fees_cents?: number;
  transaction_date: string;
  notes?: string | null;
}

export interface UpdateInvestmentTransactionDTO {
  transaction_date?: string;
  fees_cents?: number;
  notes?: string | null;
}

export interface InvestmentTransactionFilterOptions {
  assetId?: string;
  transactionType?: InvestmentTransactionType;
  startDate?: string;
  endDate?: string;
}

const INV_TX_SELECT_COLUMNS =
  'id, user_id, asset_id, transaction_type, quantity, unit_price_cents, fees_cents, transaction_date, notes, created_at, updated_at';

export class InvestmentTransactionRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(
    userId: string,
    filters: InvestmentTransactionFilterOptions = {},
  ): InvestmentTransactionWithAsset[] {
    const conditions: string[] = ['t.user_id = ?'];
    const params: string[] = [userId];

    if (filters.assetId) {
      conditions.push('t.asset_id = ?');
      params.push(filters.assetId);
    }
    if (filters.transactionType) {
      conditions.push('t.transaction_type = ?');
      params.push(filters.transactionType);
    }
    if (filters.startDate) {
      conditions.push('t.transaction_date >= ?');
      params.push(filters.startDate);
    }
    if (filters.endDate) {
      conditions.push('t.transaction_date <= ?');
      params.push(filters.endDate);
    }

    const stmt = this.db.prepare(`
      SELECT
        t.id,
        t.user_id,
        t.asset_id,
        t.transaction_type,
        t.quantity,
        t.unit_price_cents,
        t.fees_cents,
        t.transaction_date,
        t.notes,
        t.created_at,
        t.updated_at,
        a.ticker,
        a.name AS asset_name,
        a.asset_type
      FROM investment_transactions t
      INNER JOIN assets a ON a.id = t.asset_id AND a.user_id = t.user_id
      WHERE ${conditions.join(' AND ')}
      ORDER BY t.transaction_date DESC, t.created_at DESC
    `);

    return stmt.all(...params) as unknown as InvestmentTransactionWithAsset[];
  }

  findById(userId: string, id: string): InvestmentTransaction | null {
    const stmt = this.db.prepare(`
      SELECT ${INV_TX_SELECT_COLUMNS}
      FROM investment_transactions
      WHERE id = ? AND user_id = ?
    `);
    const result = stmt.get(id, userId) as unknown as InvestmentTransaction | undefined;
    return result ?? null;
  }

  findByAssetIdChronological(userId: string, assetId: string): InvestmentTransaction[] {
    const stmt = this.db.prepare(`
      SELECT ${INV_TX_SELECT_COLUMNS}
      FROM investment_transactions
      WHERE user_id = ? AND asset_id = ?
      ORDER BY transaction_date ASC, created_at ASC
    `);
    return stmt.all(userId, assetId) as unknown as InvestmentTransaction[];
  }

  create(userId: string, dto: CreateInvestmentTransactionDTO): InvestmentTransaction {
    const id = dto.id ?? randomUUID();
    const feesCents = dto.fees_cents ?? 0;

    const stmt = this.db.prepare(`
      INSERT INTO investment_transactions (
        id, user_id, asset_id, transaction_type, quantity, unit_price_cents, fees_cents, transaction_date, notes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id,
      userId,
      dto.asset_id,
      dto.transaction_type,
      dto.quantity,
      dto.unit_price_cents,
      feesCents,
      dto.transaction_date,
      dto.notes ?? null,
    );

    const created = this.findById(userId, id);
    if (!created) {
      throw new Error(`Falha ao recuperar operação recém-criada com id ${id}`);
    }
    return created;
  }

  update(
    userId: string,
    id: string,
    dto: UpdateInvestmentTransactionDTO,
  ): InvestmentTransaction | null {
    const existing = this.findById(userId, id);
    if (!existing) {
      return null;
    }

    const transaction_date = dto.transaction_date ?? existing.transaction_date;
    const fees_cents = dto.fees_cents ?? existing.fees_cents;
    const notes = dto.notes !== undefined ? dto.notes : existing.notes;

    const stmt = this.db.prepare(`
      UPDATE investment_transactions
      SET transaction_date = ?, fees_cents = ?, notes = ?, updated_at = datetime('now')
      WHERE id = ? AND user_id = ?
    `);
    stmt.run(transaction_date, fees_cents, notes, id, userId);

    return this.findById(userId, id);
  }

  delete(userId: string, id: string): boolean {
    const stmt = this.db.prepare(`
      DELETE FROM investment_transactions
      WHERE id = ? AND user_id = ?
    `);
    const info = stmt.run(id, userId) as { changes?: number };
    return (info.changes ?? 0) > 0;
  }
}
