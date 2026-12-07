import { Router } from 'express';
import { FinanceController } from '../controllers/finance.controller.js';

export function createFinanceRouter(controller = new FinanceController()): Router {
  const router = Router();

  // Categories
  router.get('/categories', controller.listCategories);
  router.post('/categories', controller.createCategory);
  router.put('/categories/:id', controller.updateCategory);
  router.delete('/categories/:id', controller.deleteCategory);

  // Incomes
  router.get('/incomes', controller.listIncomes);
  router.post('/incomes', controller.createIncome);
  router.put('/incomes/:id', controller.updateIncome);
  router.delete('/incomes/:id', controller.deleteIncome);

  // Expenses
  router.get('/expenses', controller.listExpenses);
  router.get('/expenses/analytics', controller.getExpenseAnalytics);
  router.post('/expenses', controller.createExpense);
  router.put('/expenses/:id', controller.updateExpense);
  router.delete('/expenses/:id', controller.deleteExpense);

  // Cash Transactions
  router.get('/transactions', controller.listTransactions);

  // Summary
  router.get('/summary', controller.getSummary);

  return router;
}
