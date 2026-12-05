import type { NextFunction, Request, Response } from 'express';
import path from 'node:path';
import { sendSuccess } from '../../../utils/response.js';
import {
  backupFilenameParamSchema,
  restoreRequestSchema,
} from '../schemas/import-export.schema.js';
import { BackupService } from '../services/backup.service.js';
import { JsonPortabilityService } from '../services/json-portability.service.js';
import { RestoreService } from '../services/restore.service.js';

export class BackupController {
  constructor(
    private readonly backupService: BackupService = new BackupService(),
    private readonly jsonPortabilityService: JsonPortabilityService = new JsonPortabilityService(),
    private readonly restoreService: RestoreService = new RestoreService(backupService),
  ) {}

  createBackup = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      const backup = this.backupService.createPhysicalBackup('backup');
      sendSuccess(res, backup, 201);
    } catch (error) {
      next(error);
    }
  };

  listBackups = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      const result = this.backupService.listBackups();
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  downloadBackup = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const { filename } = backupFilenameParamSchema.parse(req.params);
      const filePath = this.backupService.getBackupFilePath(filename);
      const safeName = path.basename(filePath);
      res.download(filePath, safeName);
    } catch (error) {
      next(error);
    }
  };

  exportJson = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      const payload = this.jsonPortabilityService.exportAll();
      const dateStr = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="aureon-export-${dateStr}.json"`);
      res.status(200).send(JSON.stringify(payload, null, 2));
    } catch (error) {
      next(error);
    }
  };

  importJson = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const result = this.jsonPortabilityService.importAll(req.body);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };

  restoreBackup = (req: Request, res: Response, next: NextFunction): void => {
    try {
      const body = restoreRequestSchema.parse(req.body);
      const result = this.restoreService.restoreFromBackup(body.filename, body.confirm);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };
}
