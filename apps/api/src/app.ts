import express, { type Application, Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import helmet from 'helmet';
import { env } from './config/env.js';
import { AppError } from './core/errors/app-error.js';
import { checkDatabaseIntegrity } from './database/connection.js';
import { errorHandler } from './middlewares/error-handler.js';
import { requireAuth } from './middlewares/auth.middleware.js';
import { originValidator } from './middlewares/origin-validator.js';
import { generalRateLimiter } from './middlewares/rate-limiter.js';
import { requestLogger } from './middlewares/request-logger.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createUsersRouter } from './modules/auth/users.routes.js';
import { createBackupRouter } from './modules/backup/routes/backup.routes.js';
import { createCreditCardsRouter } from './modules/credit-cards/routes/credit-card.routes.js';
import { createDashboardRouter } from './modules/dashboard/routes/dashboard.routes.js';
import { createDividendsRouter } from './modules/dividends/routes/dividend.routes.js';
import { createFinanceRouter } from './modules/finance/routes/finance.routes.js';
import { createInvestmentsRouter } from './modules/investments/routes/investment.routes.js';
import { createSettingsRouter } from './modules/settings/routes/settings.routes.js';
import { sendError, sendSuccess } from './utils/response.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_WEB_DIST_DIR = path.resolve(__dirname, '../../web/dist');

export interface CreateAppOptions {
  serveStatic?: boolean;
  staticDir?: string;
}

export function createApp(options?: CreateAppOptions): Application {
  const app = express();

  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
          imgSrc: ["'self'", 'data:', 'blob:'],
          connectSrc: ["'self'"],
          fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
          objectSrc: ["'none'"],
          upgradeInsecureRequests: null,
        },
      },
      crossOriginOpenerPolicy: false,
    }),
  );
  app.use(originValidator);
  app.use(express.json({ limit: '10mb' }));
  app.use(requestLogger);

  app.get('/health', (_req, res) => {
    try {
      const integrity = checkDatabaseIntegrity();
      if (!integrity.ok) {
        return sendError(
          res,
          503,
          'DATABASE_UNHEALTHY',
          'Database integrity check failed',
          integrity.details,
        );
      }

      return sendSuccess(res, {
        status: 'ok',
        database: 'ok',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
      });
    } catch {
      return sendError(res, 503, 'DATABASE_UNAVAILABLE', 'Database connection failed');
    }
  });

  const apiV1 = Router();
  apiV1.use(generalRateLimiter);

  apiV1.get('/', (_req, res) => {
    return sendSuccess(res, {
      name: 'Aureon API',
      version: 'v1',
    });
  });

  apiV1.use('/auth', createAuthRouter());
  apiV1.use('/users', requireAuth, createUsersRouter());
  apiV1.use('/settings', requireAuth, createSettingsRouter());
  apiV1.use('/finance', requireAuth, createFinanceRouter());
  apiV1.use('/credit-cards', requireAuth, createCreditCardsRouter());
  apiV1.use('/investments', requireAuth, createInvestmentsRouter());
  apiV1.use('/dividends', requireAuth, createDividendsRouter());
  apiV1.use('/dashboard', requireAuth, createDashboardRouter());
  apiV1.use('/backup', requireAuth, createBackupRouter());

  app.use('/api/v1', apiV1);

  const shouldServeStatic = options?.serveStatic ?? env.NODE_ENV === 'production';
  const staticDir = options?.staticDir ?? DEFAULT_WEB_DIST_DIR;

  if (shouldServeStatic && fs.existsSync(staticDir)) {
    const indexHtmlPath = path.join(staticDir, 'index.html');

    app.use(
      express.static(staticDir, {
        index: false,
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('index.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
          } else if (
            filePath.includes(`${path.sep}assets${path.sep}`) ||
            /\.[a-f0-9]{8,}\./i.test(filePath)
          ) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          } else {
            res.setHeader('Cache-Control', 'no-cache');
          }
        },
      }),
    );

    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/v1') || req.path === '/health') {
        next();
        return;
      }

      if (!fs.existsSync(indexHtmlPath)) {
        next();
        return;
      }

      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(indexHtmlPath);
    });
  }

  app.use((req, _res, next) => {
    next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found`, 'ROUTE_NOT_FOUND'));
  });

  app.use(errorHandler);

  return app;
}
