import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { CategoryType, RecurringRule } from '../types/index.js';

export interface CreateRecurringRuleDTO {
  id?: string;
  kind: CategoryType;
  description: string;
  amount_cents: number;
  category_id: string;
  notes?: string | null;
  frequency: 'monthly' | 'yearly';
  day_of_month: number;
  start_date: string;
  end_date?: string | null;
  credit_card_id?: string | null;
}

export type UpdateRecurringRuleDTO = Partial<
  Pick<
    CreateRecurringRuleDTO,
    'description' | 'amount_cents' | 'day_of_month' | 'start_date' | 'end_date' | 'notes'
  >
> & { is_active?: number };

const RULE_SELECT_COLUMNS = `id, user_id, kind, description, amount_cents, category_id, notes,
             frequency, day_of_month, start_date, end_date, is_active, credit_card_id, created_at, updated_at`;

export class RecurringRuleRepository {
  constructor(private readonly db: DatabaseSync) {}

  create(userId: string, dto: CreateRecurringRuleDTO): RecurringRule;
  /** @deprecated Legacy overload until CreditCardService migrates to userId in Task 4 */
  create(dto: CreateRecurringRuleDTO): RecurringRule;
  create(arg1: string | CreateRecurringRuleDTO, arg2?: CreateRecurringRuleDTO): RecurringRule {
    const userId = typeof arg1 === 'string' ? arg1 : null;
    const dto = typeof arg1 === 'string' ? arg2! : arg1;
    const id = dto.id ?? randomUUID();

    const stmt = this.db.prepare(`
      INSERT INTO recurring_rules (
        id, user_id, kind, description, amount_cents, category_id, notes,
        frequency, day_of_month, start_date, end_date, is_active, credit_card_id
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
    `);
    stmt.run(
      id,
      userId,
      dto.kind,
      dto.description,
      dto.amount_cents,
      dto.category_id,
      dto.notes ?? null,
      dto.frequency,
      dto.day_of_month,
      dto.start_date,
      dto.end_date ?? null,
      dto.credit_card_id ?? null,
    );

    const created = userId
      ? this.findById(userId, id)
      : ((this.db
          .prepare(`SELECT ${RULE_SELECT_COLUMNS} FROM recurring_rules WHERE id = ?`)
          .get(id) as unknown as RecurringRule | undefined) ?? null);
    if (!created) {
      throw new Error('Falha ao criar regra de recorrência');
    }
    return created;
  }

  findById(userId: string, id: string): RecurringRule | null {
    const stmt = this.db.prepare(`
      SELECT ${RULE_SELECT_COLUMNS}
      FROM recurring_rules
      WHERE id = ? AND user_id = ?
    `);
    const row = stmt.get(id, userId) as unknown as RecurringRule | undefined;
    return row ?? null;
  }

  findByCreditCardId(userId: string, creditCardId: string, kind?: CategoryType): RecurringRule[];
  /** @deprecated Legacy overload until CreditCardService migrates to userId in Task 4 */
  findByCreditCardId(creditCardId: string, kind?: CategoryType): RecurringRule[];
  findByCreditCardId(
    arg1: string,
    arg2?: string | CategoryType,
    arg3?: CategoryType,
  ): RecurringRule[] {
    const hasUserId =
      arg3 !== undefined || (arg2 !== undefined && arg2 !== 'income' && arg2 !== 'expense');
    const userId = hasUserId ? arg1 : undefined;
    const creditCardId = hasUserId ? arg2! : arg1;
    const kind = hasUserId ? arg3 : (arg2 as CategoryType | undefined);

    const conditions = ['credit_card_id = ?'];
    const params: string[] = [creditCardId];
    if (userId) {
      conditions.push('user_id = ?');
      params.push(userId);
    }
    if (kind) {
      conditions.push('kind = ?');
      params.push(kind);
    }

    const stmt = this.db.prepare(`
      SELECT ${RULE_SELECT_COLUMNS}
      FROM recurring_rules
      WHERE ${conditions.join(' AND ')}
    `);
    return stmt.all(...params) as unknown as RecurringRule[];
  }

  findActiveUpToDate(
    userId: string,
    endOfMonthIso: string,
    startOfMonthIso: string,
  ): RecurringRule[];
  /** @deprecated Legacy overload until CreditCardService migrates to userId in Task 4 */
  findActiveUpToDate(endOfMonthIso: string, startOfMonthIso: string): RecurringRule[];
  findActiveUpToDate(arg1: string, arg2: string, arg3?: string): RecurringRule[] {
    if (arg3 !== undefined) {
      const stmt = this.db.prepare(`
        SELECT ${RULE_SELECT_COLUMNS}
        FROM recurring_rules
        WHERE user_id = ?
          AND is_active = 1
          AND start_date <= ?
          AND (end_date IS NULL OR end_date >= ?)
      `);
      return stmt.all(arg1, arg2, arg3) as unknown as RecurringRule[];
    }

    const stmt = this.db.prepare(`
      SELECT ${RULE_SELECT_COLUMNS}
      FROM recurring_rules
      WHERE is_active = 1
        AND start_date <= ?
        AND (end_date IS NULL OR end_date >= ?)
    `);
    return stmt.all(arg1, arg2) as unknown as RecurringRule[];
  }

  update(userId: string, id: string, dto: UpdateRecurringRuleDTO): RecurringRule | null;
  /** @deprecated Legacy overload until CreditCardService migrates to userId in Task 4 */
  update(id: string, dto: UpdateRecurringRuleDTO): RecurringRule | null;
  update(
    arg1: string,
    arg2: string | UpdateRecurringRuleDTO,
    arg3?: UpdateRecurringRuleDTO,
  ): RecurringRule | null {
    if (typeof arg2 !== 'string') {
      const id = arg1;
      const dto = arg2;
      const existing = this.db
        .prepare(`SELECT ${RULE_SELECT_COLUMNS} FROM recurring_rules WHERE id = ?`)
        .get(id) as unknown as RecurringRule | undefined;
      if (!existing) return null;

      this.db
        .prepare(`
          UPDATE recurring_rules
          SET description = ?, amount_cents = ?, day_of_month = ?, start_date = ?, end_date = ?, is_active = ?, notes = ?, updated_at = datetime('now')
          WHERE id = ?
        `)
        .run(
          dto.description ?? existing.description,
          dto.amount_cents ?? existing.amount_cents,
          dto.day_of_month ?? existing.day_of_month,
          dto.start_date ?? existing.start_date,
          dto.end_date !== undefined ? dto.end_date : existing.end_date,
          dto.is_active !== undefined ? dto.is_active : existing.is_active,
          dto.notes !== undefined ? dto.notes : existing.notes,
          id,
        );
      return (
        (this.db
          .prepare(`SELECT ${RULE_SELECT_COLUMNS} FROM recurring_rules WHERE id = ?`)
          .get(id) as unknown as RecurringRule | undefined) ?? null
      );
    }

    const userId = arg1;
    const id = arg2;
    const dto = arg3!;
    const existing = this.findById(userId, id);
    if (!existing) return null;

    const stmt = this.db.prepare(`
      UPDATE recurring_rules
      SET description = ?, amount_cents = ?, day_of_month = ?, start_date = ?, end_date = ?, is_active = ?, notes = ?, updated_at = datetime('now')
      WHERE id = ? AND user_id = ?
    `);
    stmt.run(
      dto.description ?? existing.description,
      dto.amount_cents ?? existing.amount_cents,
      dto.day_of_month ?? existing.day_of_month,
      dto.start_date ?? existing.start_date,
      dto.end_date !== undefined ? dto.end_date : existing.end_date,
      dto.is_active !== undefined ? dto.is_active : existing.is_active,
      dto.notes !== undefined ? dto.notes : existing.notes,
      id,
      userId,
    );
    return this.findById(userId, id);
  }

  deleteByCreditCardId(userId: string, creditCardId: string, kind?: CategoryType): number;
  /** @deprecated Legacy overload until CreditCardService migrates to userId in Task 4 */
  deleteByCreditCardId(creditCardId: string, kind?: CategoryType): number;
  deleteByCreditCardId(arg1: string, arg2?: string | CategoryType, arg3?: CategoryType): number {
    const hasUserId =
      arg3 !== undefined || (arg2 !== undefined && arg2 !== 'income' && arg2 !== 'expense');
    const userId = hasUserId ? arg1 : undefined;
    const creditCardId = hasUserId ? arg2! : arg1;
    const kind = hasUserId ? arg3 : (arg2 as CategoryType | undefined);

    const conditions = ['credit_card_id = ?'];
    const params: string[] = [creditCardId];
    if (userId) {
      conditions.push('user_id = ?');
      params.push(userId);
    }
    if (kind) {
      conditions.push('kind = ?');
      params.push(kind);
    }

    const stmt = this.db.prepare(`DELETE FROM recurring_rules WHERE ${conditions.join(' AND ')}`);
    const res = stmt.run(...params);
    return Number(res.changes);
  }

  findExcludedRuleIdsForMonth(userId: string, occurrenceMonth: string): Set<string>;
  /** @deprecated Legacy overload until CreditCardService migrates to userId in Task 4 */
  findExcludedRuleIdsForMonth(occurrenceMonth: string): Set<string>;
  findExcludedRuleIdsForMonth(arg1: string, arg2?: string): Set<string> {
    const stmt =
      arg2 !== undefined
        ? this.db.prepare(`
          SELECT re.rule_id
          FROM recurring_exclusions re
          INNER JOIN recurring_rules rr ON rr.id = re.rule_id
          WHERE rr.user_id = ? AND re.occurrence_month = ?
        `)
        : this.db.prepare(`
          SELECT rule_id
          FROM recurring_exclusions
          WHERE occurrence_month = ?
        `);
    const rows = (arg2 !== undefined ? stmt.all(arg1, arg2) : stmt.all(arg1)) as Array<{
      rule_id: string;
    }>;
    return new Set(rows.map((r) => r.rule_id));
  }

  addExclusion(userId: string, ruleId: string, occurrenceMonth: string): void;
  /** @deprecated Legacy overload until CreditCardService migrates to userId in Task 4 */
  addExclusion(ruleId: string, occurrenceMonth: string): void;
  addExclusion(arg1: string, arg2: string, arg3?: string): void {
    if (arg3 !== undefined) {
      const stmt = this.db.prepare(`
        INSERT OR IGNORE INTO recurring_exclusions (rule_id, occurrence_month)
        SELECT id, ?
        FROM recurring_rules
        WHERE id = ? AND user_id = ?
      `);
      stmt.run(arg3, arg2, arg1);
      return;
    }

    const stmt = this.db.prepare(`
      INSERT OR IGNORE INTO recurring_exclusions (rule_id, occurrence_month)
      VALUES (?, ?)
    `);
    stmt.run(arg1, arg2);
  }

  deleteById(userId: string, id: string): boolean {
    const stmt = this.db.prepare(`DELETE FROM recurring_rules WHERE id = ? AND user_id = ?`);
    const res = stmt.run(id, userId);
    return Number(res.changes) > 0;
  }
}
