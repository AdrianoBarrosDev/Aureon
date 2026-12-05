import { Router } from 'express';
import { requireLocalPin } from '../../../middlewares/local-auth.js';
import { pinRateLimiter } from '../../../middlewares/rate-limiter.js';
import { SettingsController } from '../controllers/settings.controller.js';

export function createSettingsRouter(controller = new SettingsController()): Router {
  const router = Router();

  router.get('/', controller.getSettings);
  router.put('/', requireLocalPin, controller.updateSettings);
  router.post('/pin', pinRateLimiter, controller.setPin);
  router.delete('/pin', pinRateLimiter, requireLocalPin, controller.removePin);

  return router;
}
