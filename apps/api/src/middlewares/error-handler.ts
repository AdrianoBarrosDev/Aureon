import type { NextFunction, Request, Response } from 'express';
import { ZodError } from 'zod';
import { env } from '../config/env.js';
import { AppError } from '../core/errors/app-error.js';
import { sendError } from '../utils/response.js';
import { logger } from './request-logger.js';

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): Response {
  if (err instanceof AppError) {
    if (!err.isOperational || err.statusCode >= 500) {
      logger.error({ err, path: req.originalUrl, method: req.method }, err.message);
    }
    return sendError(res, err.statusCode, err.code, err.message, err.details);
  }

  if (err instanceof ZodError) {
    return sendError(res, 400, 'VALIDATION_ERROR', 'Validation failed', err.flatten());
  }

  const errorMessage = err instanceof Error ? err.message : 'Unknown error';
  logger.error({ err, path: req.originalUrl, method: req.method }, errorMessage);

  const clientMessage = env.NODE_ENV === 'production' ? 'Internal server error' : errorMessage;

  return sendError(res, 500, 'INTERNAL_SERVER_ERROR', clientMessage);
}
