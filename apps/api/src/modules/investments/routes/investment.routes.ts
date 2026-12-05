import { Router } from 'express';
import { InvestmentController } from '../controllers/investment.controller.js';
import { QuoteController } from '../controllers/quote.controller.js';

export function createInvestmentsRouter(
  investmentController = new InvestmentController(),
  quoteController = new QuoteController(),
): Router {
  const router = Router();

  // Assets
  router.get('/assets', investmentController.listAssets);
  router.post('/assets', investmentController.createAsset);
  router.get('/assets/:id', investmentController.getAssetById);
  router.put('/assets/:id', investmentController.updateAsset);
  router.delete('/assets/:id', investmentController.deleteAsset);

  // Asset Prices / Quotes
  router.post('/assets/:id/prices', quoteController.updatePrice);
  router.get('/assets/:id/prices', quoteController.getPriceHistory);

  // Investment Transactions
  router.get('/transactions', investmentController.listTransactions);
  router.post('/transactions', investmentController.recordTransaction);
  router.delete('/transactions/:id', investmentController.deleteTransaction);

  // Portfolio
  router.get('/portfolio', investmentController.getPortfolio);

  return router;
}
