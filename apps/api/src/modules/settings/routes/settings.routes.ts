import { Router } from 'express';
import { requireAdmin, requireAuth } from '../../../middlewares/auth.middleware.js';
import { SettingsController } from '../controllers/settings.controller.js';

export function createSettingsRouter(controller = new SettingsController()): Router {
  const router = Router();

  router.use(requireAuth);

  router.get('/', controller.getUserSettings);
  router.put('/', controller.updateUserSettings);
  router.get('/system', requireAdmin, controller.getSystemSettings);
  router.put('/system', requireAdmin, controller.updateSystemSettings);

  return router;
}
