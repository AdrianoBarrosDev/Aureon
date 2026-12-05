import { Router } from 'express';
import { pinRateLimiter } from '../../../middlewares/rate-limiter.js';
import { SettingsController } from '../controllers/settings.controller.js';

export function createAuthRouter(controller = new SettingsController()): Router {
  const router = Router();

  router.get('/status', controller.getAuthStatus);
  router.post('/verify-pin', pinRateLimiter, controller.verifyPin);

  return router;
}
