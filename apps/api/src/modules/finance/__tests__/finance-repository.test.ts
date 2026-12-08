import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import * as fs from 'node:fs';
import * as path from 'node:path';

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

  beforeEach(() => {
    db = new DatabaseSync(':memory:');
    db.exec('PRAGMA foreign_keys = ON;');

    const migrationPath = path.resolve(
      __dirname,
      '../../../database/migrations/002_finance_tables.sql',
    );
    const sql = fs.readFileSync(migrationPath, 'utf-8');
    db.exec(sql);

    const ccMigrationPath = path.resolve(
      __dirname,
      '../../../database/migrations/007_credit_cards_tables.sql',
    );
    db.exec(fs.readFileSync(ccMigrationPath, 'utf-8'));

    const recMigrationPath = path.resolve(
      __dirname,
      '../../../database/migrations/008_recurring_rules.sql',
    );
    db.exec(fs.readFileSync(recMigrationPath, 'utf-8'));

    const vrMigrationPath = path.resolve(
      __dirname,
      '../../../database/migrations/013_add_vr_card_support.sql',
    );
    db.exec(fs.readFileSync(vrMigrationPath, 'utf-8'));

    const ccRecMigrationPath = path.resolve(
      __dirname,
      '../../../database/migrations/014_credit_card_recurring_rules.sql',
    );
    db.exec(fs.readFileSync(ccRecMigrationPath, 'utf-8'));

    categoryRepo = new CategoryRepository(db);
    incomeRepo = new IncomeRepository(db);
    expenseRepo = new ExpenseRepository(db);
    cashRepo = new CashTransactionRepository(db);
  });

  describe('CategoryRepository', () => {
    it('deve listar categorias padrão semeadas pela migration', () => {
      const categories = categoryRepo.findAll();
      expect(categories.length).toBeGreaterThanOrEqual(10);
      expect(categories.some((c) => c.name === 'Salário')).toBe(true);
      expect(categories.some((c) => c.name === 'Alimentação')).toBe(true);
    });

    it('deve criar, buscar por id, atualizar e excluir uma categoria', () => {
      const created = categoryRepo.create({
        name: 'Consultoria',
        category_type: 'income',
        color: '#123456',
      });

      expect(created.id).toBeDefined();
      expect(created.name).toBe('Consultoria');

      const found = categoryRepo.findById(created.id);
      expect(found).not.toBeNull();
      expect(found?.name).toBe('Consultoria');

      const updated = categoryRepo.update(created.id, { name: 'Consultoria Tech' });
      expect(updated?.name).toBe('Consultoria Tech');

      const deleted = categoryRepo.delete(created.id);
      expect(deleted).toBe(true);
      expect(categoryRepo.findById(created.id)).toBeNull();
    });
  });

  describe('IncomeRepository', () => {
    it('deve criar rendimento e buscar por período e categoria com somatório correto', () => {
      const cat = categoryRepo.create({ name: 'Bônus', category_type: 'income' });

      incomeRepo.create({
        category_id: cat.id,
        description: 'Bônus Semestral',
        amount_cents: 100000,
        received_date: '2026-06-15',
      });

      incomeRepo.create({
        category_id: cat.id,
        description: 'Bônus Anual',
        amount_cents: 200000,
        received_date: '2026-12-15',
      });

      // Filtrar apenas o segundo semestre até final de novembro (deve vir apenas 1 ou nenhum)
      const junList = incomeRepo.findByPeriod('2026-06-01', '2026-06-30');
      expect(junList).toHaveLength(1);
      expect(junList[0]?.amount_cents).toBe(100000);

      // Soma total no ano de 2026
      const totalYear = incomeRepo.sumByPeriod('2026-01-01', '2026-12-31');
      expect(totalYear).toBe(300000);

      // Soma de período sem registros
      const totalEmpty = incomeRepo.sumByPeriod('2025-01-01', '2025-12-31');
      expect(totalEmpty).toBe(0);
    });

    it('deve atualizar e deletar rendimento', () => {
      const cat = categoryRepo.findAll()[0]!;
      const item = incomeRepo.create({
        category_id: cat.id,
        description: 'Inicial',
        amount_cents: 50000,
        received_date: '2026-01-10',
      });

      const updated = incomeRepo.update(item.id, {
        description: 'Atualizado',
        amount_cents: 60000,
      });
      expect(updated?.description).toBe('Atualizado');
      expect(updated?.amount_cents).toBe(60000);

      const deleted = incomeRepo.delete(item.id);
      expect(deleted).toBe(true);
      expect(incomeRepo.findById(item.id)).toBeNull();
    });
  });

  describe('ExpenseRepository', () => {
    it('deve criar despesa e realizar filtragens por período e status de pagamento', () => {
      const cat = categoryRepo.findAll().find((c) => c.category_type === 'expense')!;

      expenseRepo.create({
        category_id: cat.id,
        description: 'Aluguel Pago',
        amount_cents: 250000,
        expense_date: '2026-05-05',
        payment_status: 'paid',
      });

      expenseRepo.create({
        category_id: cat.id,
        description: 'Aluguel Pendente',
        amount_cents: 250000,
        expense_date: '2026-06-05',
        payment_status: 'pending',
      });

      const paidOnly = expenseRepo.findByPeriod('2026-05-01', '2026-06-30', undefined, 'paid');
      expect(paidOnly).toHaveLength(1);
      expect(paidOnly[0]?.description).toBe('Aluguel Pago');

      const sumPending = expenseRepo.sumByPeriod('2026-05-01', '2026-06-30', undefined, 'pending');
      expect(sumPending).toBe(250000);

      const sumAll = expenseRepo.sumByPeriod('2026-05-01', '2026-06-30');
      expect(sumAll).toBe(500000);
    });
  });

  describe('CashTransactionRepository', () => {
    it('deve criar movimentação de caixa e consultar histórico ordenado por data', () => {
      cashRepo.create({
        transaction_type: 'inflow',
        amount_cents: 100000,
        transaction_date: '2026-01-01',
        description: 'Depósito inicial',
      });

      cashRepo.create({
        transaction_type: 'outflow',
        amount_cents: 20000,
        transaction_date: '2026-01-05',
        description: 'Pagamento conta',
      });

      const list = cashRepo.findAll();
      expect(list).toHaveLength(2);
      expect(list[0]?.transaction_date).toBe('2026-01-05');
      expect(list[1]?.transaction_date).toBe('2026-01-01');

      const filtered = cashRepo.findByPeriod('2026-01-02', '2026-01-10');
      expect(filtered).toHaveLength(1);
      expect(filtered[0]?.description).toBe('Pagamento conta');
    });
  });
});
