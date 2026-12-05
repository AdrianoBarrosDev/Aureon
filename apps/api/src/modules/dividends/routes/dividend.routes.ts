import { Router } from 'express';
import { DividendController } from '../controllers/dividend.controller.js';

export function createDividendsRouter(
  controller = new DividendController(),
): Router {
  const router = Router();

  router.get('/upcoming', controller.getUpcoming);
  router.get('/history', controller.getHistory);
  router.get('/', controller.list);
  router.post('/', controller.create);
  router.get('/:id', controller.getById);
  router.put('/:id', controller.update);
  router.patch('/:id/status', controller.updateStatus);
  router.delete('/:id', controller.remove);

  return router;
}
