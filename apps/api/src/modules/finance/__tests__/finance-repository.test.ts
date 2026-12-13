import { describe, it, expect, beforeEach } from 'vitest';
import type { DatabaseSync } from 'node:sqlite';

import { createDatabaseConnection } from '../../../database/connection.js';
import { runMigrations } from '../../../database/migrator.js';
import { seedDefaultsForNewUser } from '../../auth/user-seed.service.js';
import {
  createCategorySchema,
  createIncomeSchema,
  createExpenseSchema,
  financeFilterQuerySchema,
} from '../schemas/finance.schema.js';
import { CategoryRepository } from '../repositories/category.repository.js';
import { IncomeRepository } from '../repositories/income.repository.js';
import { ExpenseRepository } from '../repositories/expense.repository.js';
import { CashTransactionRepository } from '../repositories/cash-transaction.repository.js';
import { RecurringRuleRepository } from '../repositories/recurring-rule.repository.js';

describe('Finance Schemas (Zod)', () => {
  describe('createCategorySchema', () => {
    it('deve validar categoria com campos válidos', () => {
      const valid = { name: 'Investimentos', category_type: 'income', color: '#10B981' };
      const parsed = createCategorySchema.parse(valid);
      expect(parsed.name).toBe('Investimentos');
      expect(parsed.category_type).toBe('income');
    });

    it('deve rejeitar tipo inválido de categoria', () => {
      const invalid = { name: 'Outros', category_type: 'invalid_type' };
      expect(() => createCategorySchema.parse(invalid)).toThrow();
    });

    it('deve rejeitar cor fora do formato hex', () => {
      const invalid = { name: 'Outros', category_type: 'expense', color: 'red' };
      expect(() => createCategorySchema.parse(invalid)).toThrow();
    });
  });

  describe('createIncomeSchema & createExpenseSchema', () => {
    it('deve rejeitar valores negativos ou zero', () => {
      expect(() =>
        createIncomeSchema.parse({
          category_id: 'cat-1',
          description: 'Salário',
          amount_cents: -500,
          received_date: '2026-11-27',
        }),
      ).toThrow();

      expect(() =>
        createExpenseSchema.parse({
          category_id: 'cat-1',
          description: 'Almoço',
          amount_cents: 0,
          expense_date: '2026-11-27',
        }),
      ).toThrow();
    });

    it('deve rejeitar datas com formato inválido', () => {
      expect(() =>
        createIncomeSchema.parse({
          category_id: 'cat-1',
          description: 'Salário',
          amount_cents: 1000,
          received_date: '27/11/2026',
        }),
      ).toThrow();
    });

    it('deve rejeitar recorrência inválida', () => {
      expect(() =>
        createIncomeSchema.parse({
          category_id: 'cat-1',
          description: 'Salário',
          amount_cents: 1000,
          received_date: '2026-11-27',
          recurrence: 'weekly' as any,
        }),
      ).toThrow();
    });
  });

  describe('financeFilterQuerySchema', () => {
    it('deve validar datas ordenadas corretamente', () => {
      const valid = { startDate: '2026-01-01', endDate: '2026-01-31' };
      expect(financeFilterQuerySchema.parse(valid)).toEqual(valid);
    });

    it('deve rejeitar startDate posterior a endDate', () => {
      const invalid = { startDate: '2026-02-01', endDate: '2026-01-01' };
      expect(() => financeFilterQuerySchema.parse(invalid)).toThrow();
    });
  });
});

describe('Finance Repositories', () => {
  let db: DatabaseSync;
  let categoryRepo: CategoryRepository;
  let incomeRepo: IncomeRepository;
  let expenseRepo: ExpenseRepository;
  let cashRepo: CashTransactionRepository;
  let recurringRuleRepo: RecurringRuleRepository;
  const userAId = 'usr_test_a';
  const userBId = 'usr_test_b';

  beforeEach(() => {
    db = createDatabaseConnection(':memory:');
    runMigrations(db);

    db.prepare(
      `INSERT INTO users (id, name, username, email, password_hash, role)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(userAId, 'User A', 'user_a', 'a@aureon.test', 'hash_a', 'admin');

    db.prepare(
      `INSERT INTO users (id, name, username, email, password_hash, role)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(userBId, 'User B', 'user_b', 'b@aureon.test', 'hash_b', 'member');

    seedDefaultsForNewUser(db, userAId);
    seedDefaultsForNewUser(db, userBId);

    categoryRepo = new CategoryRepository(db);
    incomeRepo = new IncomeRepository(db);
    expenseRepo = new ExpenseRepository(db);
    cashRepo = new CashTransactionRepository(db);
    recurringRuleRepo = new RecurringRuleRepository(db);
  });

  describe('CategoryRepository', () => {
    it('deve listar categorias padrão semeadas para o usuário com is_protected e fallback', () => {
      const categories = categoryRepo.findAll(userAId);
      expect(categories.length).toBe(11);
      expect(categories.some((c) => c.name === 'Salário' && !c.is_protected)).toBe(true);
      expect(categories.some((c) => c.name === 'Alimentação' && !c.is_protected)).toBe(true);

      const fallbackIncome = categoryRepo.findFallbackByType(userAId, 'income');
      expect(fallbackIncome).not.toBeNull();
      expect(fallbackIncome?.fallback_key).toBe('income_other');
      expect(fallbackIncome?.is_protected).toBe(true);

      const fallbackExpense = categoryRepo.findFallbackByType(userAId, 'expense');
      expect(fallbackExpense).not.toBeNull();
      expect(fallbackExpense?.fallback_key).toBe('expense_other');
      expect(fallbackExpense?.is_protected).toBe(true);
    });

    it('deve criar, buscar por id, atualizar e excluir uma categoria respeitando isolamento por usuário', () => {
      const created = categoryRepo.create(userAId, {
        name: 'Consultoria',
        category_type: 'income',
        color: '#123456',
      });

      expect(created.id).toBeDefined();
      expect(created.name).toBe('Consultoria');
      expect(created.user_id).toBe(userAId);

      // Usuário B não enxerga, não atualiza nem exclui categoria do Usuário A
      expect(categoryRepo.findById(userBId, created.id)).toBeNull();
      expect(categoryRepo.update(userBId, created.id, { name: 'Hack' })).toBeNull();
      expect(categoryRepo.delete(userBId, created.id)).toBe(false);
      expect(categoryRepo.findAll(userBId).some((c) => c.id === created.id)).toBe(false);

      const found = categoryRepo.findById(userAId, created.id);
      expect(found).not.toBeNull();
      expect(found?.name).toBe('Consultoria');

      const updated = categoryRepo.update(userAId, created.id, { name: 'Consultoria Tech' });
      expect(updated?.name).toBe('Consultoria Tech');

      const deleted = categoryRepo.delete(userAId, created.id);
      expect(deleted).toBe(true);
      expect(categoryRepo.findById(userAId, created.id)).toBeNull();
    });
  });

  describe('IncomeRepository', () => {
    it('deve criar rendimento e buscar por período e categoria com somatório e isolamento por usuário', () => {
      const catA = categoryRepo.create(userAId, { name: 'Bônus', category_type: 'income' });
      const catB = categoryRepo.create(userBId, { name: 'Bônus B', category_type: 'income' });

      incomeRepo.create(userAId, {
        category_id: catA.id,
        description: 'Bônus Semestral',
        amount_cents: 100000,
        received_date: '2026-06-15',
      });

      incomeRepo.create(userAId, {
        category_id: catA.id,
        description: 'Bônus Anual',
        amount_cents: 200000,
        received_date: '2026-12-15',
      });

      incomeRepo.create(userBId, {
        category_id: catB.id,
        description: 'Rendimento B',
        amount_cents: 999999,
        received_date: '2026-06-15',
      });

      const junList = incomeRepo.findByPeriod(userAId, '2026-06-01', '2026-06-30');
      expect(junList).toHaveLength(1);
      expect(junList[0]?.amount_cents).toBe(100000);

      const totalYear = incomeRepo.sumByPeriod(userAId, '2026-01-01', '2026-12-31');
      expect(totalYear).toBe(300000);

      const totalEmpty = incomeRepo.sumByPeriod(userAId, '2025-01-01', '2025-12-31');
      expect(totalEmpty).toBe(0);
    });

    it('deve atualizar, deletar e buscar recorrências pendentes de caixa apenas do próprio usuário', () => {
      const catA = categoryRepo.findByType(userAId, 'income')[0]!;
      const item = incomeRepo.create(userAId, {
        category_id: catA.id,
        description: 'Inicial',
        amount_cents: 50000,
        received_date: '2026-01-10',
      });

      expect(incomeRepo.findById(userBId, item.id)).toBeNull();
      expect(incomeRepo.update(userBId, item.id, { description: 'Hack' })).toBeNull();
      expect(incomeRepo.delete(userBId, item.id)).toBe(false);

      const updated = incomeRepo.update(userAId, item.id, {
        description: 'Atualizado',
        amount_cents: 60000,
      });
      expect(updated?.description).toBe('Atualizado');
      expect(updated?.amount_cents).toBe(60000);

      const deleted = incomeRepo.delete(userAId, item.id);
      expect(deleted).toBe(true);
      expect(incomeRepo.findById(userAId, item.id)).toBeNull();
    });
  });

  describe('ExpenseRepository', () => {
    it('deve criar despesa e realizar filtragens por período e status de pagamento isoladas por usuário', () => {
      const catA = categoryRepo.findByType(userAId, 'expense')[0]!;
      const catB = categoryRepo.findByType(userBId, 'expense')[0]!;

      const expA = expenseRepo.create(userAId, {
        category_id: catA.id,
        description: 'Aluguel Pago',
        amount_cents: 250000,
        expense_date: '2026-05-05',
        payment_status: 'paid',
      });

      expenseRepo.create(userAId, {
        category_id: catA.id,
        description: 'Aluguel Pendente',
        amount_cents: 250000,
        expense_date: '2026-06-05',
        payment_status: 'pending',
      });

      expenseRepo.create(userBId, {
        category_id: catB.id,
        description: 'Despesa B',
        amount_cents: 900000,
        expense_date: '2026-05-05',
        payment_status: 'paid',
      });

      const paidOnly = expenseRepo.findByPeriod(userAId, '2026-05-01', '2026-06-30', undefined, 'paid');
      expect(paidOnly).toHaveLength(1);
      expect(paidOnly[0]?.description).toBe('Aluguel Pago');

      const sumPending = expenseRepo.sumByPeriod(userAId, '2026-05-01', '2026-06-30', undefined, 'pending');
      expect(sumPending).toBe(250000);

      const sumAll = expenseRepo.sumByPeriod(userAId, '2026-05-01', '2026-06-30');
      expect(sumAll).toBe(500000);

      expect(expenseRepo.findById(userBId, expA.id)).toBeNull();
      expect(expenseRepo.delete(userBId, expA.id)).toBe(false);
    });
  });

  describe('CashTransactionRepository', () => {
    it('deve criar movimentação de caixa e consultar histórico isolado por usuário', () => {
      const txA = cashRepo.create(userAId, {
        transaction_type: 'inflow',
        amount_cents: 100000,
        transaction_date: '2026-01-01',
        description: 'Depósito inicial',
        reference_type: 'income',
        reference_id: 'ref-1',
      });

      cashRepo.create(userAId, {
        transaction_type: 'outflow',
        amount_cents: 20000,
        transaction_date: '2026-01-05',
        description: 'Pagamento conta',
      });

      cashRepo.create(userBId, {
        transaction_type: 'inflow',
        amount_cents: 500000,
        transaction_date: '2026-01-03',
        description: 'Depósito B',
        reference_type: 'income',
        reference_id: 'ref-1',
      });

      const list = cashRepo.findAll(userAId);
      expect(list).toHaveLength(2);
      expect(list[0]?.transaction_date).toBe('2026-01-05');
      expect(list[1]?.transaction_date).toBe('2026-01-01');

      const filtered = cashRepo.findByPeriod(userAId, '2026-01-02', '2026-01-10');
      expect(filtered).toHaveLength(1);
      expect(filtered[0]?.description).toBe('Pagamento conta');

      expect(cashRepo.findById(userBId, txA.id)).toBeNull();
      expect(cashRepo.findByReference(userAId, 'income', 'ref-1')?.amount_cents).toBe(100000);
      expect(cashRepo.findByReference(userBId, 'income', 'ref-1')?.amount_cents).toBe(500000);
      expect(cashRepo.deleteByReference(userBId, 'income', 'ref-1')).toBe(true);
      expect(cashRepo.findById(userAId, txA.id)).not.toBeNull();
    });
  });

  describe('RecurringRuleRepository', () => {
    it('deve isolar regras de recorrência e exclusões por usuário', () => {
      const catA = categoryRepo.findByType(userAId, 'expense')[0]!;
      const ruleA = recurringRuleRepo.create(userAId, {
        kind: 'expense',
        description: 'Aluguel',
        amount_cents: 200000,
        category_id: catA.id,
        frequency: 'monthly',
        day_of_month: 5,
        start_date: '2026-01-05',
      });

      expect(recurringRuleRepo.findById(userBId, ruleA.id)).toBeNull();
      expect(recurringRuleRepo.findActiveUpToDate(userBId, '2026-02-28', '2026-02-01')).toHaveLength(0);
      expect(recurringRuleRepo.findActiveUpToDate(userAId, '2026-02-28', '2026-02-01')).toHaveLength(1);

      // Usuário B não consegue adicionar exclusão na regra do Usuário A
      recurringRuleRepo.addExclusion(userBId, ruleA.id, '2026-02');
      expect(recurringRuleRepo.findExcludedRuleIdsForMonth(userAId, '2026-02').size).toBe(0);

      // Usuário A consegue excluir um mês da sua própria regra
      recurringRuleRepo.addExclusion(userAId, ruleA.id, '2026-02');
      expect(recurringRuleRepo.findExcludedRuleIdsForMonth(userAId, '2026-02').has(ruleA.id)).toBe(true);
      expect(recurringRuleRepo.findExcludedRuleIdsForMonth(userBId, '2026-02').size).toBe(0);

      expect(recurringRuleRepo.deleteById(userBId, ruleA.id)).toBe(false);
      expect(recurringRuleRepo.deleteById(userAId, ruleA.id)).toBe(true);
    });
  });
});
