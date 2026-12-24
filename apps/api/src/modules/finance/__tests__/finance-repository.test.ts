import { describe, it, expect, beforeEach } from 'vitest';
import { prisma } from '../../../database/prisma.js';
import { resetTestDatabase } from '../../../__tests__/helpers/db-test-helper.js';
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
          recurrence: 'weekly' as unknown as 'none',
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
  let categoryRepo: CategoryRepository;
  let incomeRepo: IncomeRepository;
  let expenseRepo: ExpenseRepository;
  let cashRepo: CashTransactionRepository;
  let recurringRuleRepo: RecurringRuleRepository;
  const userAId = 'usr_test_a';
  const userBId = 'usr_test_b';

  beforeEach(async () => {
    await resetTestDatabase();

    await prisma.user.createMany({
      data: [
        {
          id: userAId,
          name: 'User A',
          username: 'user_a',
          email: 'a@aureon.test',
          password_hash: 'hash_a',
          role: 'admin',
        },
        {
          id: userBId,
          name: 'User B',
          username: 'user_b',
          email: 'b@aureon.test',
          password_hash: 'hash_b',
          role: 'member',
        },
      ],
    });

    await seedDefaultsForNewUser(prisma, userAId);
    await seedDefaultsForNewUser(prisma, userBId);

    categoryRepo = new CategoryRepository(prisma);
    incomeRepo = new IncomeRepository(prisma);
    expenseRepo = new ExpenseRepository(prisma);
    cashRepo = new CashTransactionRepository(prisma);
    recurringRuleRepo = new RecurringRuleRepository(prisma);
  });

  describe('CategoryRepository', () => {
    it('deve listar categorias padrão semeadas para o usuário com is_protected e fallback', async () => {
      const categories = await categoryRepo.findAll(userAId);
      expect(categories.length).toBe(11);
      expect(categories.some((c) => c.name === 'Salário' && !c.is_protected)).toBe(true);
      expect(categories.some((c) => c.name === 'Alimentação' && !c.is_protected)).toBe(true);

      const fallbackIncome = await categoryRepo.findFallbackByType(userAId, 'income');
      expect(fallbackIncome).not.toBeNull();
      expect(fallbackIncome?.fallback_key).toBe('income_other');
      expect(fallbackIncome?.is_protected).toBe(true);

      const fallbackExpense = await categoryRepo.findFallbackByType(userAId, 'expense');
      expect(fallbackExpense).not.toBeNull();
      expect(fallbackExpense?.fallback_key).toBe('expense_other');
      expect(fallbackExpense?.is_protected).toBe(true);
    });

    it('deve criar, buscar por id, atualizar e excluir uma categoria respeitando isolamento por usuário', async () => {
      const created = await categoryRepo.create(userAId, {
        name: 'Consultoria',
        category_type: 'income',
        color: '#123456',
      });

      expect(created.id).toBeDefined();
      expect(created.name).toBe('Consultoria');
      expect(created.user_id).toBe(userAId);

      // Usuário B não enxerga, não atualiza nem exclui categoria do Usuário A
      expect(await categoryRepo.findById(userBId, created.id)).toBeNull();
      expect(await categoryRepo.update(userBId, created.id, { name: 'Hack' })).toBeNull();
      expect(await categoryRepo.delete(userBId, created.id)).toBe(false);
      expect((await categoryRepo.findAll(userBId)).some((c) => c.id === created.id)).toBe(false);

      const found = await categoryRepo.findById(userAId, created.id);
      expect(found).not.toBeNull();
      expect(found?.name).toBe('Consultoria');

      const updated = await categoryRepo.update(userAId, created.id, { name: 'Consultoria Tech' });
      expect(updated?.name).toBe('Consultoria Tech');

      const deleted = await categoryRepo.delete(userAId, created.id);
      expect(deleted).toBe(true);
      expect(await categoryRepo.findById(userAId, created.id)).toBeNull();
    });
  });

  describe('IncomeRepository', () => {
    it('deve criar rendimento e buscar por período e categoria com somatório e isolamento por usuário', async () => {
      const catA = await categoryRepo.create(userAId, { name: 'Bônus', category_type: 'income' });
      const catB = await categoryRepo.create(userBId, { name: 'Bônus B', category_type: 'income' });

      await incomeRepo.create(userAId, {
        category_id: catA.id,
        description: 'Bônus Semestral',
        amount_cents: 100000,
        received_date: '2026-06-15',
      });

      await incomeRepo.create(userAId, {
        category_id: catA.id,
        description: 'Bônus Anual',
        amount_cents: 200000,
        received_date: '2026-12-15',
      });

      await incomeRepo.create(userBId, {
        category_id: catB.id,
        description: 'Rendimento B',
        amount_cents: 999999,
        received_date: '2026-06-15',
      });

      const junList = await incomeRepo.findByPeriod(userAId, '2026-06-01', '2026-06-30');
      expect(junList).toHaveLength(1);
      expect(junList[0]?.amount_cents).toBe(100000);

      const totalYear = await incomeRepo.sumByPeriod(userAId, '2026-01-01', '2026-12-31');
      expect(totalYear).toBe(300000);

      const totalEmpty = await incomeRepo.sumByPeriod(userAId, '2025-01-01', '2025-12-31');
      expect(totalEmpty).toBe(0);
    });

    it('deve atualizar, deletar e buscar recorrências pendentes de caixa apenas do próprio usuário', async () => {
      const catA = (await categoryRepo.findByType(userAId, 'income'))[0]!;
      const item = await incomeRepo.create(userAId, {
        category_id: catA.id,
        description: 'Inicial',
        amount_cents: 50000,
        received_date: '2026-01-10',
      });

      expect(await incomeRepo.findById(userBId, item.id)).toBeNull();
      expect(await incomeRepo.update(userBId, item.id, { description: 'Hack' })).toBeNull();
      expect(await incomeRepo.delete(userBId, item.id)).toBe(false);

      const updated = await incomeRepo.update(userAId, item.id, {
        description: 'Atualizado',
        amount_cents: 60000,
      });
      expect(updated?.description).toBe('Atualizado');
      expect(updated?.amount_cents).toBe(60000);

      const deleted = await incomeRepo.delete(userAId, item.id);
      expect(deleted).toBe(true);
      expect(await incomeRepo.findById(userAId, item.id)).toBeNull();
    });
  });

  describe('ExpenseRepository', () => {
    it('deve criar despesa e realizar filtragens por período e status de pagamento isoladas por usuário', async () => {
      const catA = (await categoryRepo.findByType(userAId, 'expense'))[0]!;
      const catB = (await categoryRepo.findByType(userBId, 'expense'))[0]!;

      const expA = await expenseRepo.create(userAId, {
        category_id: catA.id,
        description: 'Aluguel Pago',
        amount_cents: 250000,
        expense_date: '2026-05-05',
        payment_status: 'paid',
      });

      await expenseRepo.create(userAId, {
        category_id: catA.id,
        description: 'Aluguel Pendente',
        amount_cents: 250000,
        expense_date: '2026-06-05',
        payment_status: 'pending',
      });

      await expenseRepo.create(userBId, {
        category_id: catB.id,
        description: 'Despesa B',
        amount_cents: 900000,
        expense_date: '2026-05-05',
        payment_status: 'paid',
      });

      const paidOnly = await expenseRepo.findByPeriod(
        userAId,
        '2026-05-01',
        '2026-06-30',
        undefined,
        'paid',
      );
      expect(paidOnly).toHaveLength(1);
      expect(paidOnly[0]?.description).toBe('Aluguel Pago');

      const sumPending = await expenseRepo.sumByPeriod(
        userAId,
        '2026-05-01',
        '2026-06-30',
        undefined,
        'pending',
      );
      expect(sumPending).toBe(250000);

      const sumAll = await expenseRepo.sumByPeriod(userAId, '2026-05-01', '2026-06-30');
      expect(sumAll).toBe(500000);

      expect(await expenseRepo.findById(userBId, expA.id)).toBeNull();
      expect(await expenseRepo.delete(userBId, expA.id)).toBe(false);
    });
  });

  describe('CashTransactionRepository', () => {
    it('deve criar movimentação de caixa e consultar histórico isolado por usuário', async () => {
      const txA = await cashRepo.create(userAId, {
        transaction_type: 'inflow',
        amount_cents: 100000,
        transaction_date: '2026-01-01',
        description: 'Depósito inicial',
        reference_type: 'income',
        reference_id: 'ref-1',
      });

      await cashRepo.create(userAId, {
        transaction_type: 'outflow',
        amount_cents: 20000,
        transaction_date: '2026-01-05',
        description: 'Pagamento conta',
      });

      await cashRepo.create(userBId, {
        transaction_type: 'inflow',
        amount_cents: 500000,
        transaction_date: '2026-01-03',
        description: 'Depósito B',
        reference_type: 'income',
        reference_id: 'ref-1',
      });

      const list = await cashRepo.findAll(userAId);
      expect(list).toHaveLength(2);
      expect(list[0]?.transaction_date).toBe('2026-01-05');
      expect(list[1]?.transaction_date).toBe('2026-01-01');

      const filtered = await cashRepo.findByPeriod(userAId, '2026-01-02', '2026-01-10');
      expect(filtered).toHaveLength(1);
      expect(filtered[0]?.description).toBe('Pagamento conta');

      expect(await cashRepo.findById(userBId, txA.id)).toBeNull();
      expect((await cashRepo.findByReference(userAId, 'income', 'ref-1'))?.amount_cents).toBe(
        100000,
      );
      expect((await cashRepo.findByReference(userBId, 'income', 'ref-1'))?.amount_cents).toBe(
        500000,
      );
      expect(await cashRepo.deleteByReference(userBId, 'income', 'ref-1')).toBe(true);
      expect(await cashRepo.findById(userAId, txA.id)).not.toBeNull();
    });
  });

  describe('RecurringRuleRepository', () => {
    it('deve isolar regras de recorrência e exclusões por usuário', async () => {
      const catA = (await categoryRepo.findByType(userAId, 'expense'))[0]!;
      const ruleA = await recurringRuleRepo.create(userAId, {
        kind: 'expense',
        description: 'Aluguel',
        amount_cents: 200000,
        category_id: catA.id,
        frequency: 'monthly',
        day_of_month: 5,
        start_date: '2026-01-05',
      });

      expect(await recurringRuleRepo.findById(userBId, ruleA.id)).toBeNull();
      expect(
        await recurringRuleRepo.findActiveUpToDate(userBId, '2026-02-28', '2026-02-01'),
      ).toHaveLength(0);
      expect(
        await recurringRuleRepo.findActiveUpToDate(userAId, '2026-02-28', '2026-02-01'),
      ).toHaveLength(1);

      // Usuário B não consegue adicionar exclusão na regra do Usuário A
      await recurringRuleRepo.addExclusion(userBId, ruleA.id, '2026-02');
      expect((await recurringRuleRepo.findExcludedRuleIdsForMonth(userAId, '2026-02')).size).toBe(
        0,
      );

      // Usuário A consegue excluir um mês da sua própria regra
      await recurringRuleRepo.addExclusion(userAId, ruleA.id, '2026-02');
      expect(
        (await recurringRuleRepo.findExcludedRuleIdsForMonth(userAId, '2026-02')).has(ruleA.id),
      ).toBe(true);
      expect((await recurringRuleRepo.findExcludedRuleIdsForMonth(userBId, '2026-02')).size).toBe(
        0,
      );

      expect(await recurringRuleRepo.deleteById(userBId, ruleA.id)).toBe(false);
      expect(await recurringRuleRepo.deleteById(userAId, ruleA.id)).toBe(true);
    });
  });
});
