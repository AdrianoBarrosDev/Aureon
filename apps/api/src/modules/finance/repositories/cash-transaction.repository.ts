import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import type { CashTransaction, CashTransactionType, ReferenceType } from '../types/index.js';

export interface CreateCashTransactionDTO {
  id?: string;
  transaction_type: CashTransactionType;
  amount_cents: number;
  transaction_date: string;
  description: string;
  reference_type?: ReferenceType | null;
  reference_id?: string | null;
}

export interface CashTransactionFilterOptions {
  startDate?: string;
  endDate?: string;
  transactionType?: CashTransactionType;
}

export class CashTransactionRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(): CashTransaction[] {
    const stmt = this.db.prepare(`
      SELECT id, transaction_type, amount_cents, transaction_date, description, reference_type, reference_id, created_at
      FROM cash_transactions
      ORDER BY transaction_date DESC, created_at DESC
    `);
    return stmt.all() as unknown as CashTransaction[];
  }

  findById(id: string): CashTransaction | null {
    const stmt = this.db.prepare(`
      SELECT id, transaction_type, amount_cents, transaction_date, description, reference_type, reference_id, created_at
      FROM cash_transactions
      WHERE id = ?
    `);
    const result = stmt.get(id) as unknown as CashTransaction | undefined;
    return result ?? null;
  }

  findByPeriod(
    startDate?: string,
    endDate?: string,
    transactionType?: CashTransactionType,
  ): CashTransaction[] {
    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (startDate) {
      conditions.push('transaction_date >= ?');
      params.push(startDate);
    }
    if (endDate) {
      conditions.push('transaction_date <= ?');
      params.push(endDate);
    }
    if (transactionType) {
      conditions.push('transaction_type = ?');
      params.push(transactionType);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const query = `
      SELECT id, transaction_type, amount_cents, transaction_date, description, reference_type, reference_id, created_at
      FROM cash_transactions
      ${whereClause}
      ORDER BY transaction_date DESC, created_at DESC
    `;

    const stmt = this.db.prepare(query);
    return stmt.all(...params) as unknown as CashTransaction[];
  }

  create(dto: CreateCashTransactionDTO): CashTransaction {
    const id = dto.id ?? randomUUID();
    const referenceType = dto.reference_type ?? null;
    const referenceId = dto.reference_id ?? null;

    const stmt = this.db.prepare(`
      INSERT INTO cash_transactions (id, transaction_type, amount_cents, transaction_date, description, reference_type, reference_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id,
      dto.transaction_type,
      dto.amount_cents,
      dto.transaction_date,
      dto.description,
      referenceType,
      referenceId,
    );

    const created = this.findById(id);
    if (!created) {
      throw new Error(`Falha ao recuperar movimentação recém-criada com id ${id}`);
    }
    return created;
  }

  delete(id: string): boolean {
    const stmt = this.db.prepare(`
      DELETE FROM cash_transactions
      WHERE id = ?
    `);
    const info = stmt.run(id) as { changes?: number };
    return (info.changes ?? 0) > 0;
  }

  findByReference(referenceType: ReferenceType, referenceId: string): CashTransaction | null {
    const stmt = this.db.prepare(`
      SELECT id, transaction_type, amount_cents, transaction_date, description, reference_type, reference_id, created_at
      FROM cash_transactions
      WHERE reference_type = ? AND reference_id = ?
    `);
    const result = stmt.get(referenceType, referenceId) as unknown as CashTransaction | undefined;
    return result ?? null;
  }

  deleteByReference(referenceType: ReferenceType, referenceId: string): boolean {
    const stmt = this.db.prepare(`
      DELETE FROM cash_transactions
      WHERE reference_type = ? AND reference_id = ?
    `);
    const info = stmt.run(referenceType, referenceId) as { changes?: number };
    return (info.changes ?? 0) > 0;
  }
}
