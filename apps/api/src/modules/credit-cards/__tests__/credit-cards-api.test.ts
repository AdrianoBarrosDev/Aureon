import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../../../app.js';
import {
  closeDatabase,
  createDatabaseConnection,
  setDatabase,
} from '../../../database/connection.js';
import { runMigrations } from '../../../database/migrator.js';
import { CreditCardService } from '../services/credit-card.service.js';

describe('Credit Cards REST API (/api/v1/credit-cards)', () => {
  beforeEach(() => {
    const db = createDatabaseConnection(':memory:');
    runMigrations(db);
    setDatabase(db);
  });

  afterEach(() => {
    closeDatabase();
  });

  it('cria, lista, atualiza e exclui cartões de crédito', async () => {
    const app = createApp();

    const createRes = await request(app).post('/api/v1/credit-cards').send({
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

    const listRes = await request(app).get('/api/v1/credit-cards');
    expect(listRes.status).toBe(200);
    expect(listRes.body.data.cards).toHaveLength(1);
    expect(listRes.body.data.cards[0].name).toBe('Nubank Ultravioleta');

    const updateRes = await request(app).put(`/api/v1/credit-cards/${cardId}`).send({
      name: 'Nubank Black',
      limit_cents: 2000000,
    });
    expect(updateRes.status).toBe(200);
    expect(updateRes.body.data.name).toBe('Nubank Black');
    expect(updateRes.body.data.limit_cents).toBe(2000000);

    const deleteRes = await request(app).delete(`/api/v1/credit-cards/${cardId}`);
    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.data).toEqual({ deleted: true });
  });

  it('aloca despesa no mês correto da fatura conforme closing_day e suporta parcelamento', async () => {
    const app = createApp();

    const cardRes = await request(app).post('/api/v1/credit-cards').send({
      name: 'Visa Infinite',
      brand: 'visa',
      last_four: '9876',
      limit_cents: 1000000,
      closing_day: 10,
      due_day: 20,
    });
    const cardId = cardRes.body.data.id;

    // Compra antes do fechamento (dia 05 < 10) -> entra na fatura de 2026-06
    const beforeClosing = await request(app).post('/api/v1/finance/expenses').send({
      category_id: 'cat_exp_food',
      description: 'Mercado',
      amount_cents: 25000,
      expense_date: '2026-06-05',
      credit_card_id: cardId,
    });
    expect(beforeClosing.status).toBe(201);
    expect(beforeClosing.body.data.invoice_month).toBe('2026-06');
    expect(beforeClosing.body.data.payment_status).toBe('pending');

    // Compra no dia do fechamento (dia 10 >= 10) parcelada em 3x -> 2026-07, 2026-08, 2026-09
    const installmentRes = await request(app).post('/api/v1/finance/expenses').send({
      category_id: 'cat_exp_other',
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

    const augInvoice = await request(app).get(`/api/v1/credit-cards/${cardId}/invoices/2026-08`);
    expect(augInvoice.status).toBe(200);
    expect(augInvoice.body.data.invoice.total_cents).toBe(3333);
    expect(augInvoice.body.data.expenses[0].installment_number).toBe(2);

    // Compra no cartão não deve gerar saída imediata em cash_transactions
    const txRes = await request(app).get('/api/v1/finance/transactions');
    expect(txRes.status).toBe(200);
    expect(txRes.body.data).toHaveLength(0);
  });

  it('calcula alertas (due_soon, overdue) e realiza pagamento/reabertura da fatura', async () => {
    const app = createApp();
    const service = new CreditCardService();

    const cardRes = await request(app).post('/api/v1/credit-cards').send({
      name: 'Inter Black',
      brand: 'mastercard',
      last_four: '1122',
      limit_cents: 500000,
      closing_day: 5,
      due_day: 12,
    });
    const cardId = cardRes.body.data.id;

    await request(app).post('/api/v1/finance/expenses').send({
      category_id: 'cat_exp_leisure',
      description: 'Restaurante',
      amount_cents: 18500,
      expense_date: '2026-10-02',
      credit_card_id: cardId,
    });

    // Fatura 2026-10 vence em 2026-10-12
    // Em 2026-10-06 (6 dias antes) -> sem alerta
    expect(service.listAlerts('2026-10-06')).toHaveLength(0);

    // Em 2026-10-07 (5 dias antes) -> due_soon
    const dueSoonAlerts = service.listAlerts('2026-10-07');
    expect(dueSoonAlerts).toHaveLength(1);
    expect(dueSoonAlerts[0].alert_status).toBe('due_soon');
    expect(dueSoonAlerts[0].days_until_due).toBe(5);

    // Em 2026-10-15 (3 dias depois) -> overdue
    const overdueAlerts = service.listAlerts('2026-10-15');
    expect(overdueAlerts).toHaveLength(1);
    expect(overdueAlerts[0].alert_status).toBe('overdue');
    expect(overdueAlerts[0].days_until_due).toBe(-3);

    // Pagar fatura
    const payRes = await request(app)
      .post(`/api/v1/credit-cards/${cardId}/invoices/2026-10/pay`)
      .send({ paid_date: '2026-10-11' });
    expect(payRes.status).toBe(200);
    expect(payRes.body.data.invoice.status).toBe('paid');
    expect(payRes.body.data.invoice.alert_status).toBe('paid');
    expect(payRes.body.data.expenses[0].payment_status).toBe('paid');

    // Alerta desaparece após pagamento
    expect(service.listAlerts('2026-10-15')).toHaveLength(0);

    // Gera uma única saída em cash_transactions
    const txAfterPay = await request(app).get('/api/v1/finance/transactions');
    expect(txAfterPay.body.data).toHaveLength(1);
    expect(txAfterPay.body.data[0].transaction_type).toBe('outflow');
    expect(txAfterPay.body.data[0].amount_cents).toBe(18500);

    // Reabrir fatura remove a saída e restaura pending
    const reopenRes = await request(app)
      .post(`/api/v1/credit-cards/${cardId}/invoices/2026-10/reopen`)
      .send();
    expect(reopenRes.status).toBe(200);
    expect(reopenRes.body.data.invoice.status).toBe('open');
    expect(reopenRes.body.data.expenses[0].payment_status).toBe('pending');

    const txAfterReopen = await request(app).get('/api/v1/finance/transactions');
    expect(txAfterReopen.body.data).toHaveLength(0);
  });

  it('filtra analytics por mês individual ou por ano com breakdown e cores das categorias', async () => {
    const app = createApp();

    const cardRes = await request(app).post('/api/v1/credit-cards').send({
      name: 'Nubank',
      brand: 'mastercard',
      last_four: '5544',
      limit_cents: 800000,
      closing_day: 25,
      due_day: 5,
    });
    const cardId = cardRes.body.data.id;

    // Despesa em Dezembro (Alimentação)
    await request(app).post('/api/v1/finance/expenses').send({
      category_id: 'cat_exp_food',
      description: 'Supermercado',
      amount_cents: 30000,
      expense_date: '2026-12-05',
      credit_card_id: cardId,
    });

    // Despesa em Dezembro (Transporte)
    await request(app).post('/api/v1/finance/expenses').send({
      category_id: 'cat_exp_transport',
      description: 'Combustível',
      amount_cents: 15000,
      expense_date: '2026-12-10',
      credit_card_id: cardId,
    });

    // Despesa em Março (Saúde)
    await request(app).post('/api/v1/finance/expenses').send({
      category_id: 'cat_exp_health',
      description: 'Farmácia',
      amount_cents: 10000,
      expense_date: '2026-03-08',
      credit_card_id: cardId,
    });

    // Filtro por ano 2026 deve retornar todos os 12 meses e breakdown por categoria com cor
    const yearRes = await request(app).get(
      `/api/v1/credit-cards/${cardId}/analytics?mode=year&year=2026`,
    );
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
      category_id: 'cat_exp_food',
      category_name: 'Alimentação',
      category_color: '#F59E0B',
      total_cents: 30000,
    });

    expect(yearRes.body.data.category_spending).toHaveLength(3);
    expect(yearRes.body.data.category_spending[0].category_color).toBe('#F59E0B');

    // Filtro por mês individual (Dezembro/2026)
    const decRes = await request(app).get(
      `/api/v1/credit-cards/${cardId}/analytics?mode=month&year=2026&month=12`,
    );
    expect(decRes.status).toBe(200);
    expect(decRes.body.data.mode).toBe('month');
    expect(decRes.body.data.month).toBe(12);
    expect(decRes.body.data.monthly_spending).toHaveLength(1);
    expect(decRes.body.data.monthly_spending[0].month).toBe('2026-12');
    expect(decRes.body.data.category_spending).toHaveLength(2);

    // Filtro por mês sem gastos (Janeiro/2026)
    const janRes = await request(app).get(
      `/api/v1/credit-cards/${cardId}/analytics?mode=month&year=2026&month=1`,
    );
    expect(janRes.status).toBe(200);
    expect(janRes.body.data.monthly_spending).toHaveLength(0);
    expect(janRes.body.data.category_spending).toHaveLength(0);
  });
});
