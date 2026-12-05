import { Router } from 'express';
import { DashboardController } from '../controllers/dashboard.controller.js';

export function createDashboardRouter(
  controller = new DashboardController(),
): Router {
  const router = Router();

  router.get('/summary', controller.getSummary);
  router.get('/evolution', controller.getEvolution);
  router.get('/events', controller.getEvents);

  return router;
}
