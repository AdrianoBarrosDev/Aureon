import { Router } from 'express';
import { requireAuth } from '../../middlewares/auth.middleware.js';
import { authRateLimiter } from '../../middlewares/rate-limiter.js';
import { AuthController } from './auth.controller.js';

export function createAuthRouter(controller = new AuthController()): Router {
  const router = Router();

  router.get('/status', controller.getStatus);
  router.post('/login', authRateLimiter, controller.login);
  router.post('/register', authRateLimiter, controller.register);
  router.post('/logout', controller.logout);

  router.get('/me', requireAuth, controller.getMe);
  router.patch('/me', requireAuth, controller.updateMe);
  router.post('/change-password', requireAuth, controller.changePassword);

  return router;
}
