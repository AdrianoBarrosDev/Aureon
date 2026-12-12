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

export class CreditCardRepository {
  constructor(private readonly db: DatabaseSync) {}

  findAll(): CreditCard[] {
    const stmt = this.db.prepare(`
      SELECT id, name, brand, last_four, limit_cents, initial_balance_cents, closing_day, due_day, recharge_day, color, created_at, updated_at
      FROM credit_cards
      ORDER BY created_at ASC
    `);
    return stmt.all() as unknown as CreditCard[];
  }

  findById(id: string): CreditCard | null {
    const stmt = this.db.prepare(`
      SELECT id, name, brand, last_four, limit_cents, initial_balance_cents, closing_day, due_day, recharge_day, color, created_at, updated_at
      FROM credit_cards
      WHERE id = ?
    `);
    const result = stmt.get(id) as unknown as CreditCard | undefined;
    return result ?? null;
  }

  create(dto: CreateCreditCardDTO): CreditCard {
    const id = dto.id ?? randomUUID();
    const stmt = this.db.prepare(`
      INSERT INTO credit_cards (id, name, brand, last_four, limit_cents, initial_balance_cents, closing_day, due_day, recharge_day, color)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(
      id,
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

    const created = this.findById(id);
    if (!created) {
      throw new Error(`Falha ao recuperar cartão recém-criado com id ${id}`);
    }
    return created;
  }

  update(id: string, dto: UpdateCreditCardDTO): CreditCard | null {
    const existing = this.findById(id);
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
      WHERE id = ?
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
    );

    return this.findById(id);
  }

  delete(id: string): boolean {
    const stmt = this.db.prepare('DELETE FROM credit_cards WHERE id = ?');
    const result = stmt.run(id);
    return Number(result.changes) > 0;
  }
}
