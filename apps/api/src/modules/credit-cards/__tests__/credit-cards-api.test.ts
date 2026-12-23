import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { Application } from 'express';
import request from 'supertest';
import { createApp } from '../../../app.js';
import {
  closeDatabase,
  createDatabaseConnection,
  setDatabase,
} from '../../../database/connection.js';
import { runMigrations } from '../../../database/migrator.js';
import {
  createTestAdminAndLogin,
  registerAndLoginUser,
} from '../../../__tests__/helpers/auth-test-helper.js';
import type { FinancialCategory } from '../../finance/types/index.js';
import { CreditCardService } from '../services/credit-card.service.js';

async function fetchUserCategories(
  app: Application,
  cookie: string,
): Promise<FinancialCategory[]> {
  const res = await request(app).get('/api/v1/finance/categories').set('Cookie', cookie);
  expect(res.status).toBe(200);
  return res.body.data as FinancialCategory[];
}

function findCategoryId(
  categories: FinancialCategory[],
  name: string,
  type: 'income' | 'expense',
): string {
  const found = categories.find((c) => c.name === name && c.category_type === type);
  if (!found) {
    throw new Error(`Categoria "${name}" (${type}) não encontrada nos defaults do usuário`);
  }
  return found.id;
}

describe('Credit Cards REST API (/api/v1/credit-cards)', () => {
  beforeEach(() => {
    const db = createDatabaseConnection(':memory:');
    runMigrations(db);
    setDatabase(db);
  });

  afterEach(() => {
    closeDatabase();
  });

  it('rejeita acesso sem autenticação com 401', async () => {
    const app = createApp();
    const listRes = await request(app).get('/api/v1/credit-cards');
    expect(listRes.status).toBe(401);

    const alertsRes = await request(app).get('/api/v1/credit-cards/alerts');
    expect(alertsRes.status).toBe(401);

    const createRes = await request(app).post('/api/v1/credit-cards').send({
      name: 'Sem Auth',
      brand: 'visa',
      last_four: '1234',
      limit_cents: 100000,
    });
    expect(createRes.status).toBe(401);
  });

  it('cria, lista, atualiza e exclui cartões de crédito', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app);

    const createRes = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Nubank Ultravioleta',
        brand: 'mastercard',
        last_four: '4321',
        limit_cents: 1500000,
        closing_day: 25,
        due_day: 5,
        color: '#133C2E',
      });

    expect(createRes.status).toBe(201);
    expect(createRes.body.success).toBe(true);
    const cardId = createRes.body.data.id;

    const listRes = await request(app).get('/api/v1/credit-cards').set('Cookie', admin.cookie);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.cards).toHaveLength(1);
    expect(listRes.body.data.cards[0].name).toBe('Nubank Ultravioleta');

    const updateRes = await request(app)
      .put(`/api/v1/credit-cards/${cardId}`)
      .set('Cookie', admin.cookie)
      .send({
        name: 'Nubank Black',
        limit_cents: 2000000,
      });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.name).toBe('Nubank Black');
    expect(updateRes.body.data.limit_cents).toBe(2000000);

    const deleteRes = await request(app)
      .delete(`/api/v1/credit-cards/${cardId}`)
      .set('Cookie', admin.cookie);
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.data).toEqual({ deleted: true });
  });

  it('aloca despesa no mês correto da fatura conforme closing_day e suporta parcelamento', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app);
    const categories = await fetchUserCategories(app, admin.cookie);
    const foodCatId = findCategoryId(categories, 'Alimentação', 'expense');
    const otherCatId = findCategoryId(categories, 'Outras Despesas', 'expense');

    const cardRes = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Visa Infinite',
        brand: 'visa',
        last_four: '9876',
        limit_cents: 1000000,
        closing_day: 10,
        due_day: 20,
      });
    const cardId = cardRes.body.data.id;

    // Compra antes do fechamento (dia 05 < 10) -> entra na fatura de 2026-06
    const beforeClosing = await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', admin.cookie)
      .send({
        category_id: foodCatId,
        description: 'Mercado',
        amount_cents: 25000,
        expense_date: '2026-06-05',
        credit_card_id: cardId,
      });
    expect(beforeClosing.status).toBe(201);
    expect(beforeClosing.body.data.invoice_month).toBe('2026-06');
    expect(beforeClosing.body.data.payment_status).toBe('pending');

    // Compra no dia do fechamento (dia 10 >= 10) parcelada em 3x -> 2026-07, 2026-08, 2026-09
    const installmentRes = await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', admin.cookie)
      .send({
        category_id: otherCatId,
        description: 'Notebook',
        amount_cents: 10000,
        expense_date: '2026-06-10',
        credit_card_id: cardId,
        installments: 3,
      });
    expect(installmentRes.status).toBe(201);
    expect(installmentRes.body.data.invoice_month).toBe('2026-07');
    expect(installmentRes.body.data.amount_cents).toBe(3334); // resto na 1ª parcela
    expect(installmentRes.body.data.installment_number).toBe(1);
    expect(installmentRes.body.data.installment_total).toBe(3);

    const augInvoice = await request(app)
      .get(`/api/v1/credit-cards/${cardId}/invoices/2026-08`)
      .set('Cookie', admin.cookie);
    expect(augInvoice.status).toBe(200);
    expect(augInvoice.body.data.invoice.total_cents).toBe(3333);
    expect(augInvoice.body.data.expenses[0].installment_number).toBe(2);

    // Compra no cartão não deve gerar saída imediata em cash_transactions
    const txRes = await request(app).get('/api/v1/finance/transactions').set('Cookie', admin.cookie);
    expect(txRes.status).toBe(200);
    expect(txRes.body.data).toHaveLength(0);
  });

  it('calcula alertas (due_soon, overdue) e realiza pagamento/reabertura da fatura', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app);
    const categories = await fetchUserCategories(app, admin.cookie);
    const leisureCatId = findCategoryId(categories, 'Lazer', 'expense');
    const service = new CreditCardService();

    const cardRes = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Inter Black',
        brand: 'mastercard',
        last_four: '1122',
        limit_cents: 500000,
        closing_day: 5,
        due_day: 12,
      });
    const cardId = cardRes.body.data.id;

    await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', admin.cookie)
      .send({
        category_id: leisureCatId,
        description: 'Restaurante',
        amount_cents: 18500,
        expense_date: '2026-10-02',
        credit_card_id: cardId,
      });

    // Fatura 2026-10 vence em 2026-10-12
    // Em 2026-10-06 (6 dias antes) -> sem alerta
    expect(service.listAlerts(admin.user.id, '2026-10-06')).toHaveLength(0);

    // Em 2026-10-07 (5 dias antes) -> due_soon
    const dueSoonAlerts = service.listAlerts(admin.user.id, '2026-10-07');
    expect(dueSoonAlerts).toHaveLength(1);
    expect(dueSoonAlerts[0].alert_status).toBe('due_soon');
    expect(dueSoonAlerts[0].days_until_due).toBe(5);

    // Em 2026-10-15 (3 dias depois) -> overdue
    const overdueAlerts = service.listAlerts(admin.user.id, '2026-10-15');
    expect(overdueAlerts).toHaveLength(1);
    expect(overdueAlerts[0].alert_status).toBe('overdue');
    expect(overdueAlerts[0].days_until_due).toBe(-3);

    // Pagar fatura
    const payRes = await request(app)
      .post(`/api/v1/credit-cards/${cardId}/invoices/2026-10/pay`)
      .set('Cookie', admin.cookie)
      .send({ paid_date: '2026-10-11' });
    expect(payRes.status).toBe(200);
    expect(payRes.body.data.invoice.status).toBe('paid');
    expect(payRes.body.data.invoice.alert_status).toBe('paid');
    expect(payRes.body.data.expenses[0].payment_status).toBe('paid');

    // Alerta desaparece após pagamento
    expect(service.listAlerts(admin.user.id, '2026-10-15')).toHaveLength(0);

    // Gera uma única saída em cash_transactions
    const txAfterPay = await request(app)
      .get('/api/v1/finance/transactions')
      .set('Cookie', admin.cookie);
    expect(txAfterPay.body.data).toHaveLength(1);
    expect(txAfterPay.body.data[0].transaction_type).toBe('outflow');
    expect(txAfterPay.body.data[0].amount_cents).toBe(18500);

    // Reabrir fatura remove a saída e restaura pending
    const reopenRes = await request(app)
      .post(`/api/v1/credit-cards/${cardId}/invoices/2026-10/reopen`)
      .set('Cookie', admin.cookie)
      .send();
    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.data.invoice.status).toBe('open');
    expect(reopenRes.body.data.expenses[0].payment_status).toBe('pending');

    const txAfterReopen = await request(app)
      .get('/api/v1/finance/transactions')
      .set('Cookie', admin.cookie);
    expect(txAfterReopen.body.data).toHaveLength(0);
  });

  it('filtra analytics por mês individual ou por ano com breakdown e cores das categorias', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app);
    const categories = await fetchUserCategories(app, admin.cookie);
    const foodCatId = findCategoryId(categories, 'Alimentação', 'expense');
    const transportCatId = findCategoryId(categories, 'Transporte', 'expense');
    const healthCatId = findCategoryId(categories, 'Saúde', 'expense');

    const cardRes = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Nubank',
        brand: 'mastercard',
        last_four: '5544',
        limit_cents: 800000,
        closing_day: 25,
        due_day: 5,
      });
    const cardId = cardRes.body.data.id;

    // Despesa em Dezembro (Alimentação)
    await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', admin.cookie)
      .send({
        category_id: foodCatId,
        description: 'Supermercado',
        amount_cents: 30000,
        expense_date: '2026-12-05',
        credit_card_id: cardId,
      });

    // Despesa em Dezembro (Transporte)
    await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', admin.cookie)
      .send({
        category_id: transportCatId,
        description: 'Combustível',
        amount_cents: 15000,
        expense_date: '2026-12-10',
        credit_card_id: cardId,
      });

    // Despesa em Março (Saúde)
    await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', admin.cookie)
      .send({
        category_id: healthCatId,
        description: 'Farmácia',
        amount_cents: 10000,
        expense_date: '2026-03-08',
        credit_card_id: cardId,
      });

    // Filtro por ano 2026 deve retornar todos os 12 meses e breakdown por categoria com cor
    const yearRes = await request(app)
      .get(`/api/v1/credit-cards/${cardId}/analytics?mode=year&year=2026`)
      .set('Cookie', admin.cookie);
    expect(yearRes.status).toBe(200);
    expect(yearRes.body.data.mode).toBe('year');
    expect(yearRes.body.data.year).toBe(2026);
    expect(yearRes.body.data.monthly_spending).toHaveLength(12);

    const decPoint = yearRes.body.data.monthly_spending.find(
      (m: { month: string }) => m.month === '2026-12',
    );
    expect(decPoint.total_cents).toBe(45000);
    expect(decPoint.by_category).toHaveLength(2);
    expect(decPoint.by_category[0]).toMatchObject({
      category_id: foodCatId,
      category_name: 'Alimentação',
      category_color: '#F59E0B',
      total_cents: 30000,
    });

    expect(yearRes.body.data.category_spending).toHaveLength(3);
    expect(yearRes.body.data.category_spending[0].category_color).toBe('#F59E0B');

    // Filtro por mês individual (Dezembro/2026)
    const decRes = await request(app)
      .get(`/api/v1/credit-cards/${cardId}/analytics?mode=month&year=2026&month=12`)
      .set('Cookie', admin.cookie);
    expect(decRes.status).toBe(200);
    expect(decRes.body.data.mode).toBe('month');
    expect(decRes.body.data.month).toBe(12);
    expect(decRes.body.data.monthly_spending).toHaveLength(1);
    expect(decRes.body.data.monthly_spending[0].month).toBe('2026-12');
    expect(decRes.body.data.category_spending).toHaveLength(2);

    // Filtro por mês sem gastos (Janeiro/2026)
    const janRes = await request(app)
      .get(`/api/v1/credit-cards/${cardId}/analytics?mode=month&year=2026&month=1`)
      .set('Cookie', admin.cookie);
    expect(janRes.status).toBe(200);
    expect(janRes.body.data.monthly_spending).toHaveLength(0);
    expect(janRes.body.data.category_spending).toHaveLength(0);
  });

  it('materializa recorrência mensal e anual no cartão sob demanda (lazy) e suporta exclusão single/all', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app);
    const categories = await fetchUserCategories(app, admin.cookie);
    const leisureCatId = findCategoryId(categories, 'Lazer', 'expense');
    const otherCatId = findCategoryId(categories, 'Outras Despesas', 'expense');

    const cardRes = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Nubank Recorrente',
        brand: 'mastercard',
        last_four: '7788',
        limit_cents: 500000,
        closing_day: 10,
        due_day: 20,
      });
    const cardId = cardRes.body.data.id as string;

    // Assinatura mensal criada em 2026-06-15 (dia 15 >= closing_day 10 -> 1ª fatura 2026-07)
    const monthlyRes = await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', admin.cookie)
      .send({
        category_id: leisureCatId,
        description: 'Streaming',
        amount_cents: 5990,
        expense_date: '2026-06-15',
        recurrence: 'monthly',
        credit_card_id: cardId,
      });
    expect(monthlyRes.status).toBe(201);
    expect(monthlyRes.body.data.invoice_month).toBe('2026-07');
    expect(monthlyRes.body.data.recurrence_rule_id).toBeTruthy();

    // Assinatura anual criada em 2026-06-05 (dia 5 < closing_day 10 -> fatura 2026-06 e 2027-06)
    const yearlyRes = await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', admin.cookie)
      .send({
        category_id: otherCatId,
        description: 'Domínio Anual',
        amount_cents: 12000,
        expense_date: '2026-06-05',
        recurrence: 'yearly',
        credit_card_id: cardId,
      });
    expect(yearlyRes.status).toBe(201);
    expect(yearlyRes.body.data.invoice_month).toBe('2026-06');

    // Consultar fatura de 2026-08 materializa a ocorrência de 2026-07-15 (que cai na fatura 2026-08)
    const augInvoice = await request(app)
      .get(`/api/v1/credit-cards/${cardId}/invoices/2026-08`)
      .set('Cookie', admin.cookie);
    expect(augInvoice.status).toBe(200);
    expect(augInvoice.body.data.invoice.total_cents).toBe(5990);
    expect(augInvoice.body.data.expenses).toHaveLength(1);
    expect(augInvoice.body.data.expenses[0].description).toBe('Streaming');
    expect(augInvoice.body.data.expenses[0].expense_date).toBe('2026-07-15');
    expect(augInvoice.body.data.expenses[0].recurrence_rule_id).toBe(
      monthlyRes.body.data.recurrence_rule_id,
    );

    // Anual NÃO aparece em 2026-08, mas aparece em 2027-06
    const jun2027Invoice = await request(app)
      .get(`/api/v1/credit-cards/${cardId}/invoices/2027-06`)
      .set('Cookie', admin.cookie);
    expect(jun2027Invoice.status).toBe(200);
    const yearlyIn2027 = jun2027Invoice.body.data.expenses.find(
      (e: { description: string }) => e.description === 'Domínio Anual',
    );
    expect(yearlyIn2027).toBeTruthy();
    expect(yearlyIn2027.expense_date).toBe('2027-06-05');

    // Nenhuma saída em cash_transactions antes do pagamento da fatura
    const txBeforePay = await request(app)
      .get('/api/v1/finance/transactions')
      .set('Cookie', admin.cookie);
    expect(txBeforePay.body.data).toHaveLength(0);

    // Excluir apenas a ocorrência de agosto (scope=single) -> não deve ser recriada ao reconsultar
    const augExpenseId = augInvoice.body.data.expenses[0].id as string;
    const delSingleRes = await request(app)
      .delete(`/api/v1/finance/expenses/${augExpenseId}?scope=single`)
      .set('Cookie', admin.cookie);
    expect(delSingleRes.status).toBe(200);

    const augAfterSingleDel = await request(app)
      .get(`/api/v1/credit-cards/${cardId}/invoices/2026-08`)
      .set('Cookie', admin.cookie);
    expect(augAfterSingleDel.body.data.expenses).toHaveLength(0);

    // Fatura de setembro (2026-09) continua materializando normalmente
    const sepInvoice = await request(app)
      .get(`/api/v1/credit-cards/${cardId}/invoices/2026-09`)
      .set('Cookie', admin.cookie);
    expect(sepInvoice.body.data.expenses).toHaveLength(1);

    // Excluir toda a recorrência (scope=all) -> remove regra e todas as ocorrências
    const sepExpenseId = sepInvoice.body.data.expenses[0].id as string;
    const delAllRes = await request(app)
      .delete(`/api/v1/finance/expenses/${sepExpenseId}?scope=all`)
      .set('Cookie', admin.cookie);
    expect(delAllRes.status).toBe(200);

    const octInvoice = await request(app)
      .get(`/api/v1/credit-cards/${cardId}/invoices/2026-10`)
      .set('Cookie', admin.cookie);
    expect(octInvoice.body.data.expenses).toHaveLength(0);
    const julInvoice = await request(app)
      .get(`/api/v1/credit-cards/${cardId}/invoices/2026-07`)
      .set('Cookie', admin.cookie);
    expect(julInvoice.body.data.expenses).toHaveLength(0);
  });

  it('permite excluir esta e as próximas recorrências no cartão (scope=future) mantendo faturas anteriores', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app);
    const categories = await fetchUserCategories(app, admin.cookie);
    const leisureCatId = findCategoryId(categories, 'Lazer', 'expense');

    const cardRes = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Visa Recorrente Future',
        brand: 'visa',
        last_four: '3344',
        limit_cents: 500000,
        closing_day: 25,
        due_day: 5,
      });
    const cardId = cardRes.body.data.id as string;

    // Assinatura iniciando em 2026-04-10 (fecha dia 25 -> fatura 2026-04)
    await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', admin.cookie)
      .send({
        category_id: leisureCatId,
        description: 'Cloud Storage',
        amount_cents: 3000,
        expense_date: '2026-04-10',
        recurrence: 'monthly',
        credit_card_id: cardId,
      });

    // Materializa maio, junho e julho
    const mayInv = await request(app)
      .get(`/api/v1/credit-cards/${cardId}/invoices/2026-05`)
      .set('Cookie', admin.cookie);
    const junInv = await request(app)
      .get(`/api/v1/credit-cards/${cardId}/invoices/2026-06`)
      .set('Cookie', admin.cookie);
    const julInv = await request(app)
      .get(`/api/v1/credit-cards/${cardId}/invoices/2026-07`)
      .set('Cookie', admin.cookie);
    expect(mayInv.body.data.expenses).toHaveLength(1);
    expect(junInv.body.data.expenses).toHaveLength(1);
    expect(julInv.body.data.expenses).toHaveLength(1);

    // Excluir junho e próximas (scope=future)
    const junExpenseId = junInv.body.data.expenses[0].id as string;
    const delRes = await request(app)
      .delete(`/api/v1/finance/expenses/${junExpenseId}?scope=future`)
      .set('Cookie', admin.cookie);
    expect(delRes.status).toBe(200);

    // Abril e Maio continuam intactos; Junho, Julho e Agosto permanecem vazios
    const aprAfter = await request(app)
      .get(`/api/v1/credit-cards/${cardId}/invoices/2026-04`)
      .set('Cookie', admin.cookie);
    const mayAfter = await request(app)
      .get(`/api/v1/credit-cards/${cardId}/invoices/2026-05`)
      .set('Cookie', admin.cookie);
    const junAfter = await request(app)
      .get(`/api/v1/credit-cards/${cardId}/invoices/2026-06`)
      .set('Cookie', admin.cookie);
    const julAfter = await request(app)
      .get(`/api/v1/credit-cards/${cardId}/invoices/2026-07`)
      .set('Cookie', admin.cookie);
    const augAfter = await request(app)
      .get(`/api/v1/credit-cards/${cardId}/invoices/2026-08`)
      .set('Cookie', admin.cookie);

    expect(aprAfter.body.data.expenses).toHaveLength(1);
    expect(mayAfter.body.data.expenses).toHaveLength(1);
    expect(junAfter.body.data.expenses).toHaveLength(0);
    expect(julAfter.body.data.expenses).toHaveLength(0);
    expect(augAfter.body.data.expenses).toHaveLength(0);
  });

  it('materializa recarga mensal do cartão VR via recurring_rules (lazy)', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app);

    const vrRes = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Alelo Refeição',
        brand: 'vr',
        last_four: '9900',
        limit_cents: 120000,
        recharge_day: 5,
      });
    expect(vrRes.status).toBe(201);

    // Consultar rendimentos de um mês futuro deve materializar a recarga VR daquele mês
    const futureMonth = '2027-03';
    const incomesRes = await request(app)
      .get(`/api/v1/finance/incomes?startDate=${futureMonth}-01&endDate=${futureMonth}-31`)
      .set('Cookie', admin.cookie);
    expect(incomesRes.status).toBe(200);
    const vrIncome = incomesRes.body.data.find(
      (i: { description: string }) => i.description === 'Recarga VR - Alelo Refeição',
    );
    expect(vrIncome).toBeTruthy();
    expect(vrIncome.amount_cents).toBe(120000);
    expect(vrIncome.received_date).toBe('2027-03-05');
    expect(vrIncome.recurrence).toBe('monthly');
    expect(vrIncome.recurrence_rule_id).toBeTruthy();
  });

  it('acumula saldo inicial e recargas entre meses no VR, respeita recharge_day e permite saldo negativo', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app);
    const categories = await fetchUserCategories(app, admin.cookie);
    const foodCatId = findCategoryId(categories, 'Alimentação', 'expense');
    const service = new CreditCardService();

    const now = new Date();
    const currentYear = now.getUTCFullYear();
    const currentMonthNum = now.getUTCMonth() + 1;
    const currentMonth = `${currentYear}-${String(currentMonthNum).padStart(2, '0')}`;
    const nextMonthDate = new Date(Date.UTC(currentYear, currentMonthNum, 1));
    const nextMonth = `${nextMonthDate.getUTCFullYear()}-${String(nextMonthDate.getUTCMonth() + 1).padStart(2, '0')}`;

    const vrRes = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', admin.cookie)
      .send({
        name: 'VR Alimentação',
        brand: 'vr',
        last_four: '5544',
        limit_cents: 95395,
        initial_balance_cents: 154306,
        recharge_day: 28,
      });
    expect(vrRes.status).toBe(201);
    const vrId = vrRes.body.data.id as string;

    // Antes do dia de recarga (dia 10 < dia 28): conta apenas o saldo inicial (154306)
    const beforeRecharge = service.listCards(admin.user.id, `${currentMonth}-10`);
    const vrBefore = beforeRecharge.cards.find((c) => c.id === vrId)!;
    expect(vrBefore.available_limit_cents).toBe(154306);

    // No dia da recarga (dia 28): soma a recarga do mês (154306 + 95395 = 249701)
    const onRecharge = service.listCards(admin.user.id, `${currentMonth}-28`);
    const vrOnRecharge = onRecharge.cards.find((c) => c.id === vrId)!;
    expect(vrOnRecharge.available_limit_cents).toBe(249701);

    // Lança despesa recorrente mensal de R$ 500,00 no VR no mês corrente
    const expRes = await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', admin.cookie)
      .send({
        category_id: foodCatId,
        description: 'Almoço mensal',
        amount_cents: 50000,
        expense_date: `${currentMonth}-10`,
        credit_card_id: vrId,
        recurrence: 'monthly',
      });
    expect(expRes.status).toBe(201);

    // No mês corrente após a despesa (dia 28): 249701 - 50000 = 199701
    const afterExp = service.listCards(admin.user.id, `${currentMonth}-28`);
    expect(afterExp.cards.find((c) => c.id === vrId)!.available_limit_cents).toBe(199701);

    // Projeção para o próximo mês: acumula 199701 + 95395 (nova recarga) - 50000 (despesa recorrente) = 245096
    const nextMonthDetails = service.getInvoiceDetails(
      admin.user.id,
      vrId,
      nextMonth,
      `${currentMonth}-10`,
    );
    expect(nextMonthDetails.available_limit_cents).toBe(245096);

    // Lança gasto alto que excede o saldo para validar exibição de saldo negativo como alerta
    const bigExpRes = await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', admin.cookie)
      .send({
        category_id: foodCatId,
        description: 'Compra extraordinária',
        amount_cents: 300000,
        expense_date: `${currentMonth}-12`,
        credit_card_id: vrId,
      });
    expect(bigExpRes.status).toBe(201);

    const negativeList = service.listCards(admin.user.id, `${currentMonth}-12`);
    expect(negativeList.cards.find((c) => c.id === vrId)!.available_limit_cents).toBe(
      154306 - 50000 - 300000,
    );
  });

  it('edita despesa de cartão de crédito e VR recalculando fatura, vencimento e saldo sem permitir troca de cartão', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app);
    const categories = await fetchUserCategories(app, admin.cookie);
    const foodCatId = findCategoryId(categories, 'Alimentação', 'expense');
    const service = new CreditCardService();

    const now = new Date();
    const currentYear = now.getUTCFullYear();
    const currentMonthNum = now.getUTCMonth() + 1;
    const currentMonth = `${currentYear}-${String(currentMonthNum).padStart(2, '0')}`;
    const nextMonthDate = new Date(Date.UTC(currentYear, currentMonthNum, 1));
    const nextMonth = `${nextMonthDate.getUTCFullYear()}-${String(nextMonthDate.getUTCMonth() + 1).padStart(2, '0')}`;

    const creditRes = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Nubank Teste',
        brand: 'mastercard',
        last_four: '1234',
        limit_cents: 500000,
        closing_day: 10,
        due_day: 20,
      });
    expect(creditRes.status).toBe(201);
    const creditCardId = creditRes.body.data.id as string;

    const vrRes = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', admin.cookie)
      .send({
        name: 'VR Teste',
        brand: 'vr',
        last_four: '5678',
        limit_cents: 100000,
        initial_balance_cents: 50000,
        recharge_day: 1,
      });
    expect(vrRes.status).toBe(201);
    const vrId = vrRes.body.data.id as string;

    // 1. Cria despesa no cartão de crédito antes do fechamento (dia 05 < 10 -> mês atual)
    const creditExpRes = await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', admin.cookie)
      .send({
        category_id: foodCatId,
        description: 'Jantar',
        amount_cents: 10000,
        expense_date: `${currentMonth}-05`,
        credit_card_id: creditCardId,
      });
    expect(creditExpRes.status).toBe(201);
    const creditExpId = creditExpRes.body.data.id as string;
    expect(creditExpRes.body.data.invoice_month).toBe(currentMonth);

    // Edita data cruzando closing_day (dia 15 >= 10 -> próxima fatura)
    const updatedCreditExp = await request(app)
      .put(`/api/v1/finance/expenses/${creditExpId}`)
      .set('Cookie', admin.cookie)
      .send({
        description: 'Jantar Especial',
        amount_cents: 15000,
        expense_date: `${currentMonth}-15`,
        credit_card_id: creditCardId,
      });
    expect(updatedCreditExp.status).toBe(200);
    expect(updatedCreditExp.body.data.description).toBe('Jantar Especial');
    expect(updatedCreditExp.body.data.amount_cents).toBe(15000);
    expect(updatedCreditExp.body.data.invoice_month).toBe(nextMonth);
    expect(updatedCreditExp.body.data.due_date).toBe(`${nextMonth}-20`);

    // 2. Cria despesa no VR e edita valor + mês
    const vrExpRes = await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', admin.cookie)
      .send({
        category_id: foodCatId,
        description: 'Almoço VR',
        amount_cents: 4000,
        expense_date: `${currentMonth}-05`,
        credit_card_id: vrId,
      });
    expect(vrExpRes.status).toBe(201);
    const vrExpId = vrExpRes.body.data.id as string;
    expect(vrExpRes.body.data.payment_status).toBe('paid');

    // Edita apenas o valor no mês atual -> saldo VR recalcula (50000 + 100000 - 10000 = 140000)
    const updatedVrAmount = await request(app)
      .put(`/api/v1/finance/expenses/${vrExpId}`)
      .set('Cookie', admin.cookie)
      .send({
        amount_cents: 10000,
      });
    expect(updatedVrAmount.status).toBe(200);
    const vrAfterAmount = service
      .listCards(admin.user.id, `${currentMonth}-10`)
      .cards.find((c) => c.id === vrId)!;
    expect(vrAfterAmount.available_limit_cents).toBe(140000);

    // Edita a data da despesa VR para o próximo mês -> invoice_month muda e payment_status permanece 'paid'
    const updatedVrDate = await request(app)
      .put(`/api/v1/finance/expenses/${vrExpId}`)
      .set('Cookie', admin.cookie)
      .send({
        expense_date: `${nextMonth}-03`,
      });
    expect(updatedVrDate.status).toBe(200);
    expect(updatedVrDate.body.data.invoice_month).toBe(nextMonth);
    expect(updatedVrDate.body.data.payment_status).toBe('paid');
    expect(updatedVrDate.body.data.due_date).toBeNull();

    // 3. Tentar trocar o cartão vinculado deve falhar com 400
    const changeCardAttempt = await request(app)
      .put(`/api/v1/finance/expenses/${creditExpId}`)
      .set('Cookie', admin.cookie)
      .send({
        credit_card_id: vrId,
      });
    expect(changeCardAttempt.status).toBe(400);
    expect(changeCardAttempt.body.error.code).toBe('CARD_CHANGE_NOT_ALLOWED');
  });

  it('não subtrai recorrências mensais futuras do limite disponível do cartão, mantendo a fatura atual e parcelamentos', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app);
    const categories = await fetchUserCategories(app, admin.cookie);
    const housingCatId = findCategoryId(categories, 'Moradia', 'expense');
    const service = new CreditCardService();

    const cardRes = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', admin.cookie)
      .send({
        name: 'Nubank Limite',
        brand: 'mastercard',
        last_four: '4321',
        limit_cents: 100000,
        closing_day: 25,
        due_day: 5,
      });
    expect(cardRes.status).toBe(201);
    const cardId = cardRes.body.data.id as string;

    const recurringRes = await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', admin.cookie)
      .send({
        category_id: housingCatId,
        description: 'Assinatura Streaming',
        amount_cents: 5000,
        expense_date: '2026-07-10',
        credit_card_id: cardId,
        recurrence: 'monthly',
      });
    expect(recurringRes.status).toBe(201);

    // Na fatura atual (2026-07), a recorrência atual consome R$ 50,00 do limite
    const initialList = service.listCards(admin.user.id, '2026-07-10');
    const initialCard = initialList.cards.find((c) => c.id === cardId)!;
    expect(initialCard.used_limit_cents).toBe(5000);
    expect(initialCard.available_limit_cents).toBe(95000);

    // Ao navegar para meses futuros (materializando as recorrências futuras), o limite disponível não deve cair
    const augDetails = service.getInvoiceDetails(admin.user.id, cardId, '2026-08', '2026-07-10');
    expect(augDetails.invoice.total_cents).toBe(5000);
    expect(augDetails.used_limit_cents).toBe(5000);
    expect(augDetails.available_limit_cents).toBe(95000);

    const sepDetails = service.getInvoiceDetails(admin.user.id, cardId, '2026-09', '2026-07-10');
    expect(sepDetails.invoice.total_cents).toBe(5000);
    expect(sepDetails.used_limit_cents).toBe(5000);
    expect(sepDetails.available_limit_cents).toBe(95000);

    const afterFutureList = service.listCards(admin.user.id, '2026-07-10');
    const afterFutureCard = afterFutureList.cards.find((c) => c.id === cardId)!;
    expect(afterFutureCard.used_limit_cents).toBe(5000);
    expect(afterFutureCard.available_limit_cents).toBe(95000);

    // Compra parcelada (3x R$ 100,00) continua abatendo todas as parcelas pendentes do limite
    const installmentRes = await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', admin.cookie)
      .send({
        category_id: housingCatId,
        description: 'Compra Parcelada',
        amount_cents: 30000,
        expense_date: '2026-07-10',
        credit_card_id: cardId,
        installments: 3,
      });
    expect(installmentRes.status).toBe(201);

    const withInstallments = service.listCards(admin.user.id, '2026-07-10');
    const cardWithInstallments = withInstallments.cards.find((c) => c.id === cardId)!;
    expect(cardWithInstallments.used_limit_cents).toBe(35000);
    expect(cardWithInstallments.available_limit_cents).toBe(65000);
  });

  it('isola cartões, faturas, alertas, analytics, recargas VR e exclusão entre usuários diferentes', async () => {
    const app = createApp();
    const userA = await createTestAdminAndLogin(app, { username: 'user_a' });
    const userB = await registerAndLoginUser(app, { username: 'user_b' });

    const catsA = await fetchUserCategories(app, userA.cookie);
    const catsB = await fetchUserCategories(app, userB.cookie);
    const foodCatA = findCategoryId(catsA, 'Alimentação', 'expense');
    const foodCatB = findCategoryId(catsB, 'Alimentação', 'expense');

    // Usuário A cria cartão de crédito e cartão VR com despesa
    const cardARes = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', userA.cookie)
      .send({
        name: 'Cartão A',
        brand: 'visa',
        last_four: '1111',
        limit_cents: 400000,
        closing_day: 5,
        due_day: 12,
      });
    expect(cardARes.status).toBe(201);
    const cardAId = cardARes.body.data.id as string;

    const vrARes = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', userA.cookie)
      .send({
        name: 'VR A',
        brand: 'vr',
        last_four: '2222',
        limit_cents: 80000,
        recharge_day: 1,
      });
    expect(vrARes.status).toBe(201);
    const vrAId = vrARes.body.data.id as string;

    await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', userA.cookie)
      .send({
        category_id: foodCatA,
        description: 'Compra Usuário A',
        amount_cents: 25000,
        expense_date: '2026-08-03',
        credit_card_id: cardAId,
      });

    // Usuário B cria seu próprio cartão e VR
    const cardBRes = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', userB.cookie)
      .send({
        name: 'Cartão B',
        brand: 'mastercard',
        last_four: '3333',
        limit_cents: 200000,
        closing_day: 25,
        due_day: 5,
      });
    expect(cardBRes.status).toBe(201);
    const cardBId = cardBRes.body.data.id as string;

    const vrBRes = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', userB.cookie)
      .send({
        name: 'VR B',
        brand: 'vr',
        last_four: '4444',
        limit_cents: 60000,
        recharge_day: 5,
      });
    expect(vrBRes.status).toBe(201);
    const vrBId = vrBRes.body.data.id as string;

    await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', userB.cookie)
      .send({
        category_id: foodCatB,
        description: 'Compra Usuário B',
        amount_cents: 12000,
        expense_date: '2027-08-10',
        credit_card_id: cardBId,
      });

    // Listagem do Usuário B retorna apenas seus próprios cartões e totais
    const listBRes = await request(app).get('/api/v1/credit-cards').set('Cookie', userB.cookie);
    expect(listBRes.status).toBe(200);
    expect(listBRes.body.data.cards).toHaveLength(2);
    expect(listBRes.body.data.cards.map((c: { id: string }) => c.id).sort()).toEqual(
      [cardBId, vrBId].sort(),
    );
    expect(listBRes.body.data.open_invoices_total_cents).toBe(12000);

    // Alertas do Usuário A não aparecem para o Usuário B
    const service = new CreditCardService();
    expect(service.listAlerts(userA.user.id, '2026-08-15')).toHaveLength(1);
    expect(service.listAlerts(userB.user.id, '2026-08-15')).toHaveLength(0);

    const alertsARes = await request(app)
      .get('/api/v1/credit-cards/alerts')
      .set('Cookie', userA.cookie);
    expect(alertsARes.status).toBe(200);
    expect(alertsARes.body.data).toHaveLength(1);
    expect(alertsARes.body.data[0].credit_card_id).toBe(cardAId);

    const alertsBRes = await request(app)
      .get('/api/v1/credit-cards/alerts')
      .set('Cookie', userB.cookie);
    expect(alertsBRes.status).toBe(200);
    expect(alertsBRes.body.data).toHaveLength(0);

    // Usuário B recebe 404 ao tentar acessar, editar, pagar, reabrir, ver analytics ou excluir cartão do Usuário A
    const putForbidden = await request(app)
      .put(`/api/v1/credit-cards/${cardAId}`)
      .set('Cookie', userB.cookie)
      .send({ name: 'Invasão' });
    expect(putForbidden.status).toBe(404);

    const deleteForbidden = await request(app)
      .delete(`/api/v1/credit-cards/${cardAId}`)
      .set('Cookie', userB.cookie);
    expect(deleteForbidden.status).toBe(404);

    const invoiceForbidden = await request(app)
      .get(`/api/v1/credit-cards/${cardAId}/invoices/2026-08`)
      .set('Cookie', userB.cookie);
    expect(invoiceForbidden.status).toBe(404);

    const payForbidden = await request(app)
      .post(`/api/v1/credit-cards/${cardAId}/invoices/2026-08/pay`)
      .set('Cookie', userB.cookie)
      .send({ paid_date: '2026-08-10' });
    expect(payForbidden.status).toBe(404);

    const reopenForbidden = await request(app)
      .post(`/api/v1/credit-cards/${cardAId}/invoices/2026-08/reopen`)
      .set('Cookie', userB.cookie)
      .send();
    expect(reopenForbidden.status).toBe(404);

    const analyticsForbidden = await request(app)
      .get(`/api/v1/credit-cards/${cardAId}/analytics?mode=year&year=2026`)
      .set('Cookie', userB.cookie);
    expect(analyticsForbidden.status).toBe(404);

    // VR do Usuário B criou recarga usando categoria do próprio Usuário B, sem misturar com Usuário A
    const incomesB = await request(app)
      .get('/api/v1/finance/incomes?startDate=2027-04-01&endDate=2027-04-30')
      .set('Cookie', userB.cookie);
    expect(incomesB.status).toBe(200);
    const vrBIncome = incomesB.body.data.find(
      (i: { credit_card_id: string | null }) => i.credit_card_id === vrBId,
    );
    expect(vrBIncome).toBeTruthy();
    expect(catsB.some((c) => c.id === vrBIncome.category_id)).toBe(true);
    expect(catsA.some((c) => c.id === vrBIncome.category_id)).toBe(false);

    // Atualiza VR do Usuário B e verifica que VR do Usuário A segue intacto
    const updateVrB = await request(app)
      .put(`/api/v1/credit-cards/${vrBId}`)
      .set('Cookie', userB.cookie)
      .send({ name: 'VR B Atualizado', limit_cents: 75000 });
    expect(updateVrB.status).toBe(200);

    const listARes = await request(app).get('/api/v1/credit-cards').set('Cookie', userA.cookie);
    expect(listARes.status).toBe(200);
    expect(listARes.body.data.cards.find((c: { id: string }) => c.id === vrAId).name).toBe('VR A');

    // Usuário A paga sua fatura e depois exclui seu VR; dados do Usuário B permanecem íntegros
    const payARes = await request(app)
      .post(`/api/v1/credit-cards/${cardAId}/invoices/2026-08/pay`)
      .set('Cookie', userA.cookie)
      .send({ paid_date: '2026-08-12' });
    expect(payARes.status).toBe(200);

    const delVrARes = await request(app)
      .delete(`/api/v1/credit-cards/${vrAId}`)
      .set('Cookie', userA.cookie);
    expect(delVrARes.status).toBe(200);

    const invoiceBRes = await request(app)
      .get(`/api/v1/credit-cards/${cardBId}/invoices/2027-08`)
      .set('Cookie', userB.cookie);
    expect(invoiceBRes.status).toBe(200);
    expect(invoiceBRes.body.data.invoice.total_cents).toBe(12000);
    expect(invoiceBRes.body.data.invoice.status).toBe('open');
  });

  it('despesa cadastrada no cartão VR desconta apenas do saldo do VR sem alterar o saldo em conta na API de Finanças e Dashboard', async () => {
    const app = createApp();
    const admin = await createTestAdminAndLogin(app, { username: 'admin_vr_balance' });
    const categories = await fetchUserCategories(app, admin.cookie);
    const salaryCatId = findCategoryId(categories, 'Salário', 'income');
    const foodCatId = findCategoryId(categories, 'Alimentação', 'expense');

    const now = new Date();
    const currentYear = now.getUTCFullYear();
    const currentMonthNum = now.getUTCMonth() + 1;
    const currentMonth = `${currentYear}-${String(currentMonthNum).padStart(2, '0')}`;
    const todayIso = now.toISOString().slice(0, 10);

    // Receita em conta de R$ 5.000,00 (no dia 01 do mês anterior para já estar no caixa independente do dia atual)
    const prevDate = new Date(Date.UTC(currentYear, currentMonthNum - 2, 5));
    const prevDateIso = prevDate.toISOString().slice(0, 10);

    const incomeRes = await request(app)
      .post('/api/v1/finance/incomes')
      .set('Cookie', admin.cookie)
      .send({
        category_id: salaryCatId,
        description: 'Salário Base',
        amount_cents: 500000,
        received_date: prevDateIso,
      });
    expect(incomeRes.status).toBe(201);

    // Cria cartão VR com saldo inicial de R$ 1.200,00 e recarga no dia 1
    const vrRes = await request(app)
      .post('/api/v1/credit-cards')
      .set('Cookie', admin.cookie)
      .send({
        name: 'VR Flash',
        brand: 'vr',
        last_four: '8877',
        limit_cents: 80000,
        initial_balance_cents: 120000,
        recharge_day: 1,
      });
    expect(vrRes.status).toBe(201);
    const vrId = vrRes.body.data.id as string;

    const summaryBefore = await request(app)
      .get(`/api/v1/finance/summary?year=${currentYear}&month=${currentMonthNum}`)
      .set('Cookie', admin.cookie);
    expect(summaryBefore.status).toBe(200);
    const cashBefore = summaryBefore.body.data.available_cash.available_cash_cents as number;
    // Recarga VR (R$ 800,00 no dia 1) NÃO deve somar ao Saldo em Conta (apenas Salário Base = 500000)
    expect(cashBefore).toBe(500000);

    const cardsBefore = await request(app).get('/api/v1/credit-cards').set('Cookie', admin.cookie);
    const vrBalanceBefore = cardsBefore.body.data.cards.find(
      (c: { id: string }) => c.id === vrId,
    ).available_limit_cents as number;
    // Saldo do cartão VR inclui saldo inicial (120000) + recarga do mês (80000) = 200000
    expect(vrBalanceBefore).toBe(200000);

    // Cadastra despesa de R$ 75,00 no cartão VR
    const expRes = await request(app)
      .post('/api/v1/finance/expenses')
      .set('Cookie', admin.cookie)
      .send({
        category_id: foodCatId,
        description: 'Almoço VR API',
        amount_cents: 7500,
        expense_date: todayIso,
        payment_status: 'pending',
        credit_card_id: vrId,
      });
    expect(expRes.status).toBe(201);

    // Saldo do cartão VR diminuiu exatamente R$ 75,00
    const cardsAfter = await request(app).get('/api/v1/credit-cards').set('Cookie', admin.cookie);
    const vrBalanceAfter = cardsAfter.body.data.cards.find(
      (c: { id: string }) => c.id === vrId,
    ).available_limit_cents as number;
    expect(vrBalanceAfter).toBe(vrBalanceBefore - 7500);

    // Saldo em conta na tela de Finanças permanece EXATAMENTE igual
    const summaryAfter = await request(app)
      .get(`/api/v1/finance/summary?year=${currentYear}&month=${currentMonthNum}`)
      .set('Cookie', admin.cookie);
    expect(summaryAfter.status).toBe(200);
    expect(summaryAfter.body.data.available_cash.available_cash_cents).toBe(cashBefore);

    // Saldo em conta no Dashboard (summary + evolution) permanece EXATAMENTE igual
    const dashSummary = await request(app)
      .get(`/api/v1/dashboard/summary?referenceDate=${todayIso}`)
      .set('Cookie', admin.cookie);
    expect(dashSummary.status).toBe(200);
    expect(dashSummary.body.data.patrimony.cash_balance_cents).toBe(cashBefore);

    const dashEvolution = await request(app)
      .get(`/api/v1/dashboard/evolution?period=30d&referenceDate=${todayIso}`)
      .set('Cookie', admin.cookie);
    expect(dashEvolution.status).toBe(200);
    const lastEvoPoint =
      dashEvolution.body.data.points[dashEvolution.body.data.points.length - 1];
    expect(lastEvoPoint.cash_balance_cents).toBe(cashBefore);

    // Tentar pagar fatura de cartão VR via API retorna 400
    const payVrRes = await request(app)
      .post(`/api/v1/credit-cards/${vrId}/invoices/${currentMonth}/pay`)
      .set('Cookie', admin.cookie)
      .send({ paid_date: todayIso });
    expect(payVrRes.status).toBe(400);
    expect(payVrRes.body.error.code).toBe('VR_CARD_INVOICE_NOT_PAYABLE');
  });
});
