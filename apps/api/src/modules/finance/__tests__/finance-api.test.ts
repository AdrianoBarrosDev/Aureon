import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import {
  closeDatabase,
  createDatabaseConnection,
  setDatabase,
} from '../../../database/connection.js';
import { runMigrations } from '../../../database/migrator.js';

describe('Finance REST API (/api/v1/finance)', () => {
  beforeEach(() => {
    const db = createDatabaseConnection(':memory:');
    runMigrations(db);
    setDatabase(db);
  });

  afterEach(() => {
    closeDatabase();
  });

  it('lista categorias padrão e permite criar e excluir categoria sem uso', async () => {
    const app = createApp();

    const listRes = await request(app).get('/api/v1/finance/categories');
    expect(listRes.status).toBe(200);
    expect(listRes.body.success).toBe(true);
    expect(listRes.body.data.length).toBeGreaterThanOrEqual(11);

    const createRes = await request(app).post('/api/v1/finance/categories').send({
      name: 'Bônus',
      category_type: 'income',
      color: '#22C55E',
    });
    expect(createRes.status).toBe(201);
    const createdId = createRes.body.data.id;

    const deleteRes = await request(app).delete(`/api/v1/finance/categories/${createdId}`);
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.data).toEqual({ deleted: true });
  });

  it('impede exclusão de categoria vinculada a lançamento (409 CONFLICT)', async () => {
    const app = createApp();

    await request(app).post('/api/v1/finance/incomes').send({
      category_id: 'cat_inc_salary',
      description: 'Salário Março',
      amount_cents: 500000,
      received_date: '2026-03-05',
      recurrence: 'monthly',
    });

    const delRes = await request(app).delete('/api/v1/finance/categories/cat_inc_salary');
    expect(delRes.status).toBe(409);
    expect(delRes.body.success).toBe(false);
    expect(delRes.body.error.code).toBe('CATEGORY_IN_USE');
    expect(delRes.body.error.details.linkedCount).toBeGreaterThanOrEqual(1);
    expect(delRes.body.error.details.fallbackCategoryId).toBe('cat_inc_other');
  });

  it('permite editar categoria e impede exclusão de Outras Despesas e Outras Receitas', async () => {
    const app = createApp();

    const renameRes = await request(app)
      .put('/api/v1/finance/categories/cat_exp_other')
      .send({ name: 'Diversos', color: '#94A3B8' });
    expect(renameRes.status).toBe(200);
    expect(renameRes.body.data.name).toBe('Diversos');
    expect(renameRes.body.data.color).toBe('#94A3B8');

    const delExpOther = await request(app).delete('/api/v1/finance/categories/cat_exp_other');
    expect(delExpOther.status).toBe(400);
    expect(delExpOther.body.error.code).toBe('DEFAULT_CATEGORY_PROTECTED');

    const delIncOther = await request(app).delete('/api/v1/finance/categories/cat_inc_other');
    expect(delIncOther.status).toBe(400);
    expect(delIncOther.body.error.code).toBe('DEFAULT_CATEGORY_PROTECTED');
  });

  it('reatribui despesas e receitas para Outras Despesas/Receitas ao excluir com reassign=true', async () => {
    const app = createApp();

    const expCatRes = await request(app).post('/api/v1/finance/categories').send({
      name: 'Assinaturas',
      category_type: 'expense',
      color: '#6366F1',
    });
    expect(expCatRes.status).toBe(201);
    const expCatId = expCatRes.body.data.id as string;

    const expRes = await request(app).post('/api/v1/finance/expenses').send({
      category_id: expCatId,
      description: 'Streaming',
      amount_cents: 4500,
      expense_date: '2026-03-10',
      payment_status: 'paid',
    });
    expect(expRes.status).toBe(201);
    const expenseId = expRes.body.data.id as string;

    const delConflict = await request(app).delete(`/api/v1/finance/categories/${expCatId}`);
    expect(delConflict.status).toBe(409);
    expect(delConflict.body.error.code).toBe('CATEGORY_IN_USE');
    expect(delConflict.body.error.details.linkedCount).toBe(1);

    const delReassign = await request(app).delete(
      `/api/v1/finance/categories/${expCatId}?reassign=true`,
    );
    expect(delReassign.status).toBe(200);
    expect(delReassign.body.data).toEqual({
      deleted: true,
      reassignedCount: 1,
      fallbackCategoryId: 'cat_exp_other',
    });

    const expensesList = await request(app).get('/api/v1/finance/expenses');
    expect(expensesList.status).toBe(200);
    const movedExpense = expensesList.body.data.find((e: { id: string }) => e.id === expenseId);
    expect(movedExpense.category_id).toBe('cat_exp_other');

    const incCatRes = await request(app).post('/api/v1/finance/categories').send({
      name: 'Cashback',
      category_type: 'income',
      color: '#10B981',
    });
    expect(incCatRes.status).toBe(201);
    const incCatId = incCatRes.body.data.id as string;

    const incRes = await request(app).post('/api/v1/finance/incomes').send({
      category_id: incCatId,
      description: 'Cashback Cartão',
      amount_cents: 2500,
      received_date: '2026-03-11',
    });
    expect(incRes.status).toBe(201);
    const incomeId = incRes.body.data.id as string;

    const delIncReassign = await request(app).delete(
      `/api/v1/finance/categories/${incCatId}?reassign=true`,
    );
    expect(delIncReassign.status).toBe(200);
    expect(delIncReassign.body.data).toEqual({
      deleted: true,
      reassignedCount: 1,
      fallbackCategoryId: 'cat_inc_other',
    });

    const incomesList = await request(app).get('/api/v1/finance/incomes');
    expect(incomesList.status).toBe(200);
    const movedIncome = incomesList.body.data.find((i: { id: string }) => i.id === incomeId);
    expect(movedIncome.category_id).toBe('cat_inc_other');
  });

  it('cria, atualiza e exclui rendimento mantendo atomicidade com cash_transactions', async () => {
    const app = createApp();

    const createRes = await request(app).post('/api/v1/finance/incomes').send({
      category_id: 'cat_inc_salary',
      description: 'Salário',
      amount_cents: 600000,
      received_date: '2026-03-05',
    });
    expect(createRes.status).toBe(201);
    const incomeId = createRes.body.data.id;

    let txRes = await request(app).get('/api/v1/finance/transactions');
    expect(txRes.status).toBe(200);
    expect(txRes.body.data).toHaveLength(1);
    expect(txRes.body.data[0].transaction_type).toBe('inflow');
    expect(txRes.body.data[0].amount_cents).toBe(600000);

    const updateRes = await request(app).put(`/api/v1/finance/incomes/${incomeId}`).send({
      amount_cents: 650000,
      description: 'Salário Reajustado',
    });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.amount_cents).toBe(650000);

    txRes = await request(app).get('/api/v1/finance/transactions');
    expect(txRes.body.data).toHaveLength(1);
    expect(txRes.body.data[0].amount_cents).toBe(650000);
    expect(txRes.body.data[0].description).toBe('Salário Reajustado');

    const delRes = await request(app).delete(`/api/v1/finance/incomes/${incomeId}`);
    expect(delRes.status).toBe(200);

    txRes = await request(app).get('/api/v1/finance/transactions');
    expect(txRes.body.data).toHaveLength(0);
  });

  it('respeita RN-005: despesa pendente não gera outflow até ser marcada como paid', async () => {
    const app = createApp();

    await request(app).post('/api/v1/finance/incomes').send({
      category_id: 'cat_inc_salary',
      description: 'Salário',
      amount_cents: 500000,
      received_date: '2026-03-05',
    });

    const expRes = await request(app).post('/api/v1/finance/expenses').send({
      category_id: 'cat_exp_housing',
      description: 'Aluguel',
      amount_cents: 180000,
      expense_date: '2026-03-10',
      due_date: '2026-03-15',
      payment_status: 'pending',
      recurrence: 'monthly',
    });
    expect(expRes.status).toBe(201);
    const expenseId = expRes.body.data.id;

    let summaryRes = await request(app).get('/api/v1/finance/summary?year=2026&month=3');
    expect(summaryRes.status).toBe(200);
    expect(summaryRes.body.data.available_cash.available_cash_cents).toBe(500000);
    expect(summaryRes.body.data.monthly_summary.total_expenses_pending_cents).toBe(180000);
    expect(summaryRes.body.data.monthly_summary.total_expenses_paid_cents).toBe(0);

    // Pagar a despesa
    const payRes = await request(app).put(`/api/v1/finance/expenses/${expenseId}`).send({
      payment_status: 'paid',
    });
    expect(payRes.status).toBe(200);

    summaryRes = await request(app).get('/api/v1/finance/summary?year=2026&month=3');
    expect(summaryRes.body.data.available_cash.available_cash_cents).toBe(320000);
    expect(summaryRes.body.data.monthly_summary.total_expenses_pending_cents).toBe(0);
    expect(summaryRes.body.data.monthly_summary.total_expenses_paid_cents).toBe(180000);
    expect(summaryRes.body.data.last_6_months).toHaveLength(6);

    // Excluir despesa paga estorna outflow
    await request(app).delete(`/api/v1/finance/expenses/${expenseId}`);
    summaryRes = await request(app).get('/api/v1/finance/summary?year=2026&month=3');
    expect(summaryRes.body.data.available_cash.available_cash_cents).toBe(500000);
  });

  it('retorna 400 para payload inválido com contrato padrão', async () => {
    const app = createApp();

    const res = await request(app).post('/api/v1/finance/incomes').send({
      category_id: 'cat_inc_salary',
      description: '',
      amount_cents: -100,
      received_date: 'invalid',
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('retorna analytics de despesas por mês ou por ano com cores das categorias', async () => {
    const app = createApp();

    await request(app).post('/api/v1/finance/expenses').send({
      category_id: 'cat_exp_housing',
      description: 'Aluguel',
      amount_cents: 150000,
      expense_date: '2026-12-05',
      payment_status: 'paid',
    });

    await request(app).post('/api/v1/finance/expenses').send({
      category_id: 'cat_exp_food',
      description: 'Supermercado',
      amount_cents: 45000,
      expense_date: '2026-12-10',
      payment_status: 'pending',
    });

    await request(app).post('/api/v1/finance/expenses').send({
      category_id: 'cat_exp_education',
      description: 'Curso',
      amount_cents: 25000,
      expense_date: '2026-04-12',
      payment_status: 'paid',
    });

    const yearRes = await request(app).get('/api/v1/finance/expenses/analytics?mode=year&year=2026');
    expect(yearRes.status).toBe(200);
    expect(yearRes.body.data.mode).toBe('year');
    expect(yearRes.body.data.year).toBe(2026);
    expect(yearRes.body.data.monthly_spending).toHaveLength(12);

    const decPoint = yearRes.body.data.monthly_spending.find(
      (m: { month: string }) => m.month === '2026-12',
    );
    expect(decPoint.total_cents).toBe(195000);
    expect(decPoint.by_category).toHaveLength(2);
    expect(decPoint.by_category[0]).toMatchObject({
      category_id: 'cat_exp_housing',
      category_name: 'Moradia',
      category_color: '#EF4444',
      total_cents: 150000,
    });

    expect(yearRes.body.data.category_spending).toHaveLength(3);
    expect(yearRes.body.data.category_spending[0].category_color).toBe('#EF4444');

    const decRes = await request(app).get(
      '/api/v1/finance/expenses/analytics?mode=month&year=2026&month=12',
    );
    expect(decRes.status).toBe(200);
    expect(decRes.body.data.mode).toBe('month');
    expect(decRes.body.data.month).toBe(12);
    expect(decRes.body.data.monthly_spending).toHaveLength(1);
    expect(decRes.body.data.category_spending).toHaveLength(2);
  });
});
