import { Router } from 'express';
import { CreditCardController } from '../controllers/credit-card.controller.js';

export function createCreditCardsRouter(controller = new CreditCardController()): Router {
  const router = Router();

  router.get('/', controller.listCards);
  router.get('/alerts', controller.listAlerts);
  router.post('/', controller.createCard);
  router.put('/:id', controller.updateCard);
  router.delete('/:id', controller.deleteCard);

  router.get('/:id/analytics', controller.getAnalytics);
  router.get('/:id/invoices/:month', controller.getInvoice);
  router.post('/:id/invoices/:month/pay', controller.payInvoice);
  router.post('/:id/invoices/:month/reopen', controller.reopenInvoice);

  return router;
}
