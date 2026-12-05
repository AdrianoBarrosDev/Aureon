import { Router } from 'express';
import { requireLocalPin } from '../../../middlewares/local-auth.js';
import { sensitiveRateLimiter } from '../../../middlewares/rate-limiter.js';
import { BackupController } from '../controllers/backup.controller.js';

export function createBackupRouter(controller = new BackupController()): Router {
  const router = Router();

  router.post('/', controller.createBackup);
  router.get('/', controller.listBackups);
  router.get('/export', controller.exportJson);
  router.post('/import', sensitiveRateLimiter, requireLocalPin, controller.importJson);
  router.post('/restore', sensitiveRateLimiter, requireLocalPin, controller.restoreBackup);
  router.get('/:filename/download', controller.downloadBackup);

  return router;
}
