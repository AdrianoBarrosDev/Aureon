import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type {
  DividendEventType,
  DividendPaymentStatus,
  DividendWithAsset,
} from '../types/index.js';

export interface CreateDividendRepoDTO {
  id?: string;
  asset_id: string;
  event_type: DividendEventType;
  amount_per_unit_cents: number;
  quantity_reference: number;
  total_amount_cents: number;
  announcement_date?: string | null;
  com_date: string;
  ex_date?: string | null;
  payment_date: string;
  payment_status: DividendPaymentStatus;
  notes?: string | null;
}

export interface UpdateDividendRepoDTO {
  asset_id?: string;
  event_type?: DividendEventType;
  amount_per_unit_cents?: number;
  quantity_reference?: number;
  total_amount_cents?: number;
  announcement_date?: string | null;
  com_date?: string;
  ex_date?: string | null;
  payment_date?: string;
  payment_status?: DividendPaymentStatus;
  notes?: string | null;
}

export interface DividendFilterOptions {
  assetId?: string;
  eventType?: DividendEventType;
  paymentStatus?: DividendPaymentStatus;
  year?: number;
  startDate?: string;
  endDate?: string;
}

const SELECT_DIVIDEND_WITH_ASSET = `
  SELECT
    d.id,
    d.user_id,
    d.asset_id,
    d.event_type,
    d.amount_per_unit_cents,
    d.quantity_reference,
    d.total_amount_cents,
    d.announcement_date,
    d.com_date,
    d.ex_date,
    d.payment_date,
    d.payment_status,
    d.notes,
    d.created_at,
    d.updated_at,
    a.ticker,
    a.name AS asset_name,
    a.asset_type
  FROM dividends d
  INNER JOIN assets a ON a.id = d.asset_id AND a.user_id = d.user_id
`;

export class DividendRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(userId: string, filters: DividendFilterOptions = {}): DividendWithAsset[] {
    const conditions: string[] = ['d.user_id = ?'];
    const params: (string | number)[] = [userId];

    if (filters.assetId) {
      conditions.push('d.asset_id = ?');
      params.push(filters.assetId);
    }
    if (filters.eventType) {
      conditions.push('d.event_type = ?');
      params.push(filters.eventType);
    }
    if (filters.paymentStatus) {
      conditions.push('d.payment_status = ?');
      params.push(filters.paymentStatus);
    }
    if (filters.year) {
      conditions.push("d.payment_date LIKE ? || '%'");
      params.push(String(filters.year));
    }
    if (filters.startDate) {
      conditions.push('d.payment_date >= ?');
      params.push(filters.startDate);
    }
    if (filters.endDate) {
      conditions.push('d.payment_date <= ?');
      params.push(filters.endDate);
    }

    const stmt = this.db.prepare(`
      ${SELECT_DIVIDEND_WITH_ASSET}
      WHERE ${conditions.join(' AND ')}
      ORDER BY d.payment_date DESC, d.created_at DESC
    `);

    return stmt.all(...params) as unknown as DividendWithAsset[];
  }

  findById(userId: string, id: string): DividendWithAsset | null {
    const stmt = this.db.prepare(`
      ${SELECT_DIVIDEND_WITH_ASSET}
      WHERE d.id = ? AND d.user_id = ?
    `);
    const result = stmt.get(id, userId) as unknown as DividendWithAsset | undefined;
    return result ?? null;
  }

  findUpcoming(userId: string, currentDate: string): DividendWithAsset[] {
    const stmt = this.db.prepare(`
      ${SELECT_DIVIDEND_WITH_ASSET}
      WHERE d.user_id = ?
        AND d.payment_status IN ('announced', 'pending')
        AND d.payment_date >= ?
      ORDER BY d.payment_date ASC, d.created_at ASC
    `);
    return stmt.all(userId, currentDate) as unknown as DividendWithAsset[];
  }

  findHistory(userId: string, year?: number): DividendWithAsset[] {
    if (year) {
      const stmt = this.db.prepare(`
        ${SELECT_DIVIDEND_WITH_ASSET}
        WHERE d.user_id = ?
          AND d.payment_status = 'paid'
          AND d.payment_date LIKE ? || '%'
        ORDER BY d.payment_date DESC, d.created_at DESC
      `);
      return stmt.all(userId, String(year)) as unknown as DividendWithAsset[];
    }

    const stmt = this.db.prepare(`
      ${SELECT_DIVIDEND_WITH_ASSET}
      WHERE d.user_id = ?
        AND d.payment_status = 'paid'
      ORDER BY d.payment_date DESC, d.created_at DESC
    `);
    return stmt.all(userId) as unknown as DividendWithAsset[];
  }

  findByAsset(userId: string, assetId: string): DividendWithAsset[] {
    const stmt = this.db.prepare(`
      ${SELECT_DIVIDEND_WITH_ASSET}
      WHERE d.user_id = ? AND d.asset_id = ?
      ORDER BY d.payment_date DESC, d.created_at DESC
    `);
    return stmt.all(userId, assetId) as unknown as DividendWithAsset[];
  }

  create(userId: string, dto: CreateDividendRepoDTO): DividendWithAsset {
    const id = dto.id ?? randomUUID();

    const stmt = this.db.prepare(`
      INSERT INTO dividends (
        id, user_id, asset_id, event_type, amount_per_unit_cents, quantity_reference,
        total_amount_cents, announcement_date, com_date, ex_date, payment_date,
        payment_status, notes
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    stmt.run(
      id,
      userId,
      dto.asset_id,
      dto.event_type,
      dto.amount_per_unit_cents,
      dto.quantity_reference,
      dto.total_amount_cents,
      dto.announcement_date ?? null,
      dto.com_date,
      dto.ex_date ?? null,
      dto.payment_date,
      dto.payment_status,
      dto.notes ?? null,
    );

    const created = this.findById(userId, id);
    if (!created) {
      throw new Error(`Falha ao recuperar provento recém-criado com id ${id}`);
    }
    return created;
  }

  update(userId: string, id: string, dto: UpdateDividendRepoDTO): DividendWithAsset | null {
    const fields: string[] = [];
    const params: (string | number | null)[] = [];

    if (dto.asset_id !== undefined) {
      fields.push('asset_id = ?');
      params.push(dto.asset_id);
    }
    if (dto.event_type !== undefined) {
      fields.push('event_type = ?');
      params.push(dto.event_type);
    }
    if (dto.amount_per_unit_cents !== undefined) {
      fields.push('amount_per_unit_cents = ?');
      params.push(dto.amount_per_unit_cents);
    }
    if (dto.quantity_reference !== undefined) {
      fields.push('quantity_reference = ?');
      params.push(dto.quantity_reference);
    }
    if (dto.total_amount_cents !== undefined) {
      fields.push('total_amount_cents = ?');
      params.push(dto.total_amount_cents);
    }
    if (dto.announcement_date !== undefined) {
      fields.push('announcement_date = ?');
      params.push(dto.announcement_date);
    }
    if (dto.com_date !== undefined) {
      fields.push('com_date = ?');
      params.push(dto.com_date);
    }
    if (dto.ex_date !== undefined) {
      fields.push('ex_date = ?');
      params.push(dto.ex_date);
    }
    if (dto.payment_date !== undefined) {
      fields.push('payment_date = ?');
      params.push(dto.payment_date);
    }
    if (dto.payment_status !== undefined) {
      fields.push('payment_status = ?');
      params.push(dto.payment_status);
    }
    if (dto.notes !== undefined) {
      fields.push('notes = ?');
      params.push(dto.notes);
    }

    if (fields.length === 0) {
      return this.findById(userId, id);
    }

    fields.push("updated_at = datetime('now')");
    params.push(id, userId);

    const stmt = this.db.prepare(`
      UPDATE dividends
      SET ${fields.join(', ')}
      WHERE id = ? AND user_id = ?
    `);
    stmt.run(...params);

    return this.findById(userId, id);
  }

  updateStatus(
    userId: string,
    id: string,
    status: DividendPaymentStatus,
    paymentDate?: string,
  ): DividendWithAsset | null {
    if (paymentDate) {
      const stmt = this.db.prepare(`
        UPDATE dividends
        SET payment_status = ?, payment_date = ?, updated_at = datetime('now')
        WHERE id = ? AND user_id = ?
      `);
      stmt.run(status, paymentDate, id, userId);
    } else {
      const stmt = this.db.prepare(`
        UPDATE dividends
        SET payment_status = ?, updated_at = datetime('now')
        WHERE id = ? AND user_id = ?
      `);
      stmt.run(status, id, userId);
    }

    return this.findById(userId, id);
  }

  delete(userId: string, id: string): boolean {
    const stmt = this.db.prepare(`
      DELETE FROM dividends
      WHERE id = ? AND user_id = ?
    `);
    const info = stmt.run(id, userId) as { changes?: number };
    return (info.changes ?? 0) > 0;
  }
}
