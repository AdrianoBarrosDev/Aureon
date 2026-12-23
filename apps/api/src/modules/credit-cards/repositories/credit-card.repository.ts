import type { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import type { CreditCard, CreditCardBrand } from '../types/index.js';

export interface CreateCreditCardDTO {
  id?: string;
  name: string;
  brand?: CreditCardBrand;
  last_four: string;
  limit_cents: number;
  initial_balance_cents?: number;
  closing_day?: number | null;
  due_day?: number | null;
  recharge_day?: number | null;
  color?: string;
}

export interface UpdateCreditCardDTO {
  name?: string;
  brand?: CreditCardBrand;
  last_four?: string;
  limit_cents?: number;
  initial_balance_cents?: number;
  closing_day?: number | null;
  due_day?: number | null;
  recharge_day?: number | null;
  color?: string;
}

const CREDIT_CARD_SELECT_COLUMNS =
  'id, user_id, name, brand, last_four, limit_cents, initial_balance_cents, closing_day, due_day, recharge_day, color, created_at, updated_at';

export class CreditCardRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(userId: string): CreditCard[] {
    const stmt = this.db.prepare(`
      SELECT ${CREDIT_CARD_SELECT_COLUMNS}
      FROM credit_cards
      WHERE user_id = ?
      ORDER BY created_at ASC
    `);
    return stmt.all(userId) as unknown as CreditCard[];
  }

  findVrCardIds(userId?: string): Set<string> {
    const stmt =
      userId !== undefined
        ? this.db.prepare(`
      SELECT id
      FROM credit_cards
      WHERE user_id = ? AND brand = 'vr'
    `)
        : this.db.prepare(`
      SELECT id
      FROM credit_cards
      WHERE brand = 'vr'
    `);
    const rows = (userId !== undefined ? stmt.all(userId) : stmt.all()) as Array<{ id: string }>;
    return new Set(rows.map((r) => r.id));
  }

  findById(id: string, userId?: string): CreditCard | null {
    const stmt =
      userId !== undefined
        ? this.db.prepare(`
      SELECT ${CREDIT_CARD_SELECT_COLUMNS}
      FROM credit_cards
      WHERE id = ? AND user_id = ?
    `)
        : this.db.prepare(`
      SELECT ${CREDIT_CARD_SELECT_COLUMNS}
      FROM credit_cards
      WHERE id = ?
    `);
    const result = (userId !== undefined ? stmt.get(id, userId) : stmt.get(id)) as unknown as
      | CreditCard
      | undefined;
    return result ?? null;
  }

  create(userId: string, dto: CreateCreditCardDTO): CreditCard {
    const id = dto.id ?? randomUUID();
    const stmt = this.db.prepare(`
      INSERT INTO credit_cards (id, user_id, name, brand, last_four, limit_cents, initial_balance_cents, closing_day, due_day, recharge_day, color)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id,
      userId,
      dto.name,
      dto.brand ?? 'mastercard',
      dto.last_four,
      dto.limit_cents,
      dto.initial_balance_cents ?? 0,
      dto.closing_day ?? null,
      dto.due_day ?? null,
      dto.recharge_day ?? null,
      dto.color ?? '#133C2E',
    );

    const created = this.findById(id, userId);
    if (!created) {
      throw new Error(`Falha ao recuperar cartão recém-criado com id ${id}`);
    }
    return created;
  }

  update(userId: string, id: string, dto: UpdateCreditCardDTO): CreditCard | null {
    const existing = this.findById(id, userId);
    if (!existing) {
      return null;
    }

    const stmt = this.db.prepare(`
      UPDATE credit_cards
      SET name = ?,
          brand = ?,
          last_four = ?,
          limit_cents = ?,
          initial_balance_cents = ?,
          closing_day = ?,
          due_day = ?,
          recharge_day = ?,
          color = ?,
          updated_at = datetime('now')
      WHERE id = ? AND user_id = ?
    `);
    stmt.run(
      dto.name ?? existing.name,
      dto.brand ?? existing.brand,
      dto.last_four ?? existing.last_four,
      dto.limit_cents ?? existing.limit_cents,
      dto.initial_balance_cents !== undefined ? dto.initial_balance_cents : existing.initial_balance_cents,
      dto.closing_day !== undefined ? dto.closing_day : existing.closing_day,
      dto.due_day !== undefined ? dto.due_day : existing.due_day,
      dto.recharge_day !== undefined ? dto.recharge_day : existing.recharge_day,
      dto.color ?? existing.color,
      id,
      userId,
    );

    return this.findById(id, userId);
  }

  delete(userId: string, id: string): boolean {
    const stmt = this.db.prepare('DELETE FROM credit_cards WHERE id = ? AND user_id = ?');
    const result = stmt.run(id, userId);
    return Number(result.changes) > 0;
  }
}
