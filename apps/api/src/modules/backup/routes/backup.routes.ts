import { Router } from 'express';
import { requireAuth } from '../../../middlewares/auth.middleware.js';
import { requirePasswordConfirmation } from '../../../middlewares/local-auth.js';
import { sensitiveRateLimiter } from '../../../middlewares/rate-limiter.js';
import { BackupController } from '../controllers/backup.controller.js';

export function createBackupRouter(controller = new BackupController()): Router {
  const router = Router();

  router.use(requireAuth);

  router.get('/export', controller.exportJson);
  router.post('/import', sensitiveRateLimiter, requirePasswordConfirmation, controller.importJson);

  return router;
}
