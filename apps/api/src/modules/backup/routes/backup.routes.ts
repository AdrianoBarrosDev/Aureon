import { Router } from 'express';
import { requireAdmin, requireAuth } from '../../../middlewares/auth.middleware.js';
import { requirePasswordConfirmation } from '../../../middlewares/local-auth.js';
import { sensitiveRateLimiter } from '../../../middlewares/rate-limiter.js';
import { BackupController } from '../controllers/backup.controller.js';

export function createBackupRouter(controller = new BackupController()): Router {
  const router = Router();

  router.use(requireAuth);

  router.post('/', requireAdmin, controller.createBackup);
  router.get('/', requireAdmin, controller.listBackups);
  router.get('/export', controller.exportJson);
  router.post('/import', sensitiveRateLimiter, requirePasswordConfirmation, controller.importJson);
  router.post(
    '/restore',
    requireAdmin,
    sensitiveRateLimiter,
    requirePasswordConfirmation,
    controller.restoreBackup,
  );
  router.get('/:filename/download', requireAdmin, controller.downloadBackup);

  return router;
}
