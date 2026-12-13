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

const CASH_TX_SELECT_COLUMNS =
  'id, user_id, transaction_type, amount_cents, transaction_date, description, reference_type, reference_id, created_at';

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export class CashTransactionRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(userId: string): CashTransaction[] {
    const stmt = this.db.prepare(`
      SELECT ${CASH_TX_SELECT_COLUMNS}
      FROM cash_transactions
      WHERE user_id = ?
      ORDER BY transaction_date DESC, created_at DESC
    `);
    return stmt.all(userId) as unknown as CashTransaction[];
  }

  findById(userId: string, id: string): CashTransaction | null {
    const stmt = this.db.prepare(`
      SELECT ${CASH_TX_SELECT_COLUMNS}
      FROM cash_transactions
      WHERE id = ? AND user_id = ?
    `);
    const result = stmt.get(id, userId) as unknown as CashTransaction | undefined;
    return result ?? null;
  }

  findByPeriod(
    userId: string,
    startDate?: string,
    endDate?: string,
    transactionType?: CashTransactionType,
  ): CashTransaction[];
  /** @deprecated Legacy overload until DashboardService migrates to userId in Task 5 */
  findByPeriod(
    startDate?: string,
    endDate?: string,
    transactionType?: CashTransactionType,
  ): CashTransaction[];
  findByPeriod(
    arg1?: string,
    arg2?: string,
    arg3?: string | CashTransactionType,
    arg4?: CashTransactionType,
  ): CashTransaction[] {
    const hasUserId = typeof arg1 === 'string' && !ISO_DATE_RE.test(arg1);
    const userId = hasUserId ? arg1 : undefined;
    const startDate = hasUserId ? arg2 : arg1;
    const endDate = hasUserId ? arg3 : arg2;
    const transactionType = hasUserId ? arg4 : (arg3 as CashTransactionType | undefined);

    const conditions: string[] = [];
    const params: (string | number)[] = [];

    if (userId) {
      conditions.push('user_id = ?');
      params.push(userId);
    }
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
      SELECT ${CASH_TX_SELECT_COLUMNS}
      FROM cash_transactions
      ${whereClause}
      ORDER BY transaction_date DESC, created_at DESC
    `;

    const stmt = this.db.prepare(query);
    return stmt.all(...params) as unknown as CashTransaction[];
  }

  create(userId: string, dto: CreateCashTransactionDTO): CashTransaction;
  /** @deprecated Legacy overload until CreditCards/Investments/Dividends migrate to userId in Tasks 4-5 */
  create(dto: CreateCashTransactionDTO): CashTransaction;
  create(arg1: string | CreateCashTransactionDTO, arg2?: CreateCashTransactionDTO): CashTransaction {
    const userId = typeof arg1 === 'string' ? arg1 : null;
    const dto = typeof arg1 === 'string' ? arg2! : arg1;

    const id = dto.id ?? randomUUID();
    const referenceType = dto.reference_type ?? null;
    const referenceId = dto.reference_id ?? null;

    const stmt = this.db.prepare(`
      INSERT INTO cash_transactions (id, user_id, transaction_type, amount_cents, transaction_date, description, reference_type, reference_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id,
      userId,
      dto.transaction_type,
      dto.amount_cents,
      dto.transaction_date,
      dto.description,
      referenceType,
      referenceId,
    );

    const created = userId
      ? this.findById(userId, id)
      : ((this.db
          .prepare(`SELECT ${CASH_TX_SELECT_COLUMNS} FROM cash_transactions WHERE id = ?`)
          .get(id) as unknown as CashTransaction | undefined) ?? null);
    if (!created) {
      throw new Error(`Falha ao recuperar movimentação recém-criada com id ${id}`);
    }
    return created;
  }

  delete(userId: string, id: string): boolean {
    const stmt = this.db.prepare(`
      DELETE FROM cash_transactions
      WHERE id = ? AND user_id = ?
    `);
    const info = stmt.run(id, userId) as { changes?: number };
    return (info.changes ?? 0) > 0;
  }

  findByReference(
    userId: string,
    referenceType: ReferenceType,
    referenceId: string,
  ): CashTransaction | null;
  /** @deprecated Legacy overload until DividendService migrates to userId in Task 5 */
  findByReference(referenceType: ReferenceType, referenceId: string): CashTransaction | null;
  findByReference(
    arg1: string,
    arg2: ReferenceType | string,
    arg3?: string,
  ): CashTransaction | null {
    const stmt =
      arg3 !== undefined
        ? this.db.prepare(`
          SELECT ${CASH_TX_SELECT_COLUMNS}
          FROM cash_transactions
          WHERE user_id = ? AND reference_type = ? AND reference_id = ?
        `)
        : this.db.prepare(`
          SELECT ${CASH_TX_SELECT_COLUMNS}
          FROM cash_transactions
          WHERE reference_type = ? AND reference_id = ?
        `);
    const result = (arg3 !== undefined ? stmt.get(arg1, arg2, arg3) : stmt.get(arg1, arg2)) as
      | CashTransaction
      | undefined;
    return result ?? null;
  }

  deleteByReference(userId: string, referenceType: ReferenceType, referenceId: string): boolean;
  /** @deprecated Legacy overload until CreditCards/Investments/Dividends migrate to userId in Tasks 4-5 */
  deleteByReference(referenceType: ReferenceType, referenceId: string): boolean;
  deleteByReference(arg1: string, arg2: ReferenceType | string, arg3?: string): boolean {
    const stmt =
      arg3 !== undefined
        ? this.db.prepare(`
          DELETE FROM cash_transactions
          WHERE user_id = ? AND reference_type = ? AND reference_id = ?
        `)
        : this.db.prepare(`
          DELETE FROM cash_transactions
          WHERE reference_type = ? AND reference_id = ?
        `);
    const info = (arg3 !== undefined ? stmt.run(arg1, arg2, arg3) : stmt.run(arg1, arg2)) as {
      changes?: number;
    };
    return (info.changes ?? 0) > 0;
  }
}
