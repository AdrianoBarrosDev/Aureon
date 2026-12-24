import type { NextFunction, Request, Response } from 'express';
import { sendSuccess } from '../../../utils/response.js';
import { JsonPortabilityService } from '../services/json-portability.service.js';

export class BackupController {
  constructor(
    private readonly jsonPortabilityService: JsonPortabilityService = new JsonPortabilityService(),
  ) {}

  exportJson = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const payload = await this.jsonPortabilityService.exportForUser(req.user!.id);
      const dateStr = new Date().toISOString().slice(0, 10);
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="aureon-export-${dateStr}.json"`);
      res.status(200).send(JSON.stringify(payload, null, 2));
    } catch (error) {
      next(error);
    }
  };

  importJson = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const rawPayload =
        req.body && typeof req.body === 'object' && 'payload' in req.body && !('data' in req.body)
          ? (req.body as { payload: unknown }).payload
          : req.body;
      const result = await this.jsonPortabilityService.importForUser(req.user!.id, rawPayload);
      sendSuccess(res, result);
    } catch (error) {
      next(error);
    }
  };
}
