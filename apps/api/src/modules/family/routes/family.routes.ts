import { Router } from 'express';
import { requireFamilyResponsible } from '../../../middlewares/family.middleware.js';
import { FamilyOverviewController } from '../controllers/family-overview.controller.js';
import { FamilyController } from '../controllers/family.controller.js';

export function createFamilyRouter(
  controller = new FamilyController(),
  overviewController = new FamilyOverviewController(),
): Router {
  const router = Router();

  // Personal family state & self-service actions (any authenticated user)
  router.get('/', controller.getMyFamily);
  router.post('/', controller.createFamily);
  router.post('/leave', controller.leaveFamily);

  // Invites received by the authenticated user
  router.get('/invites/received', controller.listReceivedInvites);
  router.post('/invites/:id/accept', controller.acceptInvite);
  router.post('/invites/:id/decline', controller.declineInvite);

  // Family management actions (responsible only)
  router.patch('/', requireFamilyResponsible, controller.renameFamily);
  router.delete('/', requireFamilyResponsible, controller.deleteFamily);
  router.post('/invites', requireFamilyResponsible, controller.createInvite);
  router.delete('/invites/:id', requireFamilyResponsible, controller.cancelInvite);
  router.post('/members/create-account', requireFamilyResponsible, controller.createMemberAccount);
  router.patch('/members/:userId', requireFamilyResponsible, controller.updateMemberRole);
  router.delete('/members/:userId', requireFamilyResponsible, controller.removeMember);

  // Family consolidated read-only overview: Dashboard, Investments & Dividends (responsible only)
  router.get(
    '/dashboard/summary',
    requireFamilyResponsible,
    overviewController.getDashboardSummary,
  );
  router.get(
    '/dashboard/evolution',
    requireFamilyResponsible,
    overviewController.getDashboardEvolution,
  );
  router.get('/dashboard/events', requireFamilyResponsible, overviewController.getDashboardEvents);
  router.get(
    '/investments/portfolio',
    requireFamilyResponsible,
    overviewController.getInvestmentsPortfolio,
  );
  router.get(
    '/investments/fixed-income',
    requireFamilyResponsible,
    overviewController.getFixedIncome,
  );
  router.get('/dividends', requireFamilyResponsible, overviewController.getDividends);

  // Family consolidated read-only overview: Finance & Credit Cards (responsible only)
  router.get('/finance/summary', requireFamilyResponsible, overviewController.getFinanceSummary);
  router.get('/finance/expenses', requireFamilyResponsible, overviewController.listExpenses);
  router.get('/finance/incomes', requireFamilyResponsible, overviewController.listIncomes);
  router.get(
    '/finance/analytics',
    requireFamilyResponsible,
    overviewController.getFinanceAnalytics,
  );
  router.get('/credit-cards', requireFamilyResponsible, overviewController.listCreditCards);
  router.get(
    '/credit-cards/:cardId/invoices/:month',
    requireFamilyResponsible,
    overviewController.getCreditCardInvoiceDetails,
  );
  router.get(
    '/credit-cards/:cardId/analytics',
    requireFamilyResponsible,
    overviewController.getCreditCardAnalytics,
  );

  return router;
}
