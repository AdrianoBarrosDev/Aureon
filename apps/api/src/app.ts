import express, { type Application, type RequestHandler, Router } from 'express';
import helmetImport, { type HelmetOptions } from 'helmet';
import { AppError } from './core/errors/app-error.js';
import { checkDatabaseIntegrity } from './database/prisma.js';
import { requireAuth } from './middlewares/auth.middleware.js';
import { errorHandler } from './middlewares/error-handler.js';
import { originValidator } from './middlewares/origin-validator.js';
import { generalRateLimiter } from './middlewares/rate-limiter.js';
import { requestLogger } from './middlewares/request-logger.js';
import { createAuthRouter } from './modules/auth/auth.routes.js';
import { createUsersRouter } from './modules/auth/users.routes.js';
import { createBackupRouter } from './modules/backup/routes/backup.routes.js';
import { createCreditCardsRouter } from './modules/credit-cards/routes/credit-card.routes.js';
import { createDashboardRouter } from './modules/dashboard/routes/dashboard.routes.js';
import { createDividendsRouter } from './modules/dividends/routes/dividend.routes.js';
import { createFamilyRouter } from './modules/family/routes/family.routes.js';
import { createFinanceRouter } from './modules/finance/routes/finance.routes.js';
import { createInvestmentsRouter } from './modules/investments/routes/investment.routes.js';
import { createSettingsRouter } from './modules/settings/routes/settings.routes.js';
import { sendError, sendSuccess } from './utils/response.js';

type HelmetFactory = (options?: Readonly<HelmetOptions>) => RequestHandler;

const createHelmet: HelmetFactory =
  typeof helmetImport === 'function'
    ? (helmetImport as HelmetFactory)
    : ((helmetImport as unknown as { default: HelmetFactory }).default);

export function createApp(): Application {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    createHelmet({
      contentSecurityPolicy: false,
      crossOriginOpenerPolicy: false,
      crossOriginResourcePolicy: false,
    }),
  );
  app.use(originValidator);
  app.use(express.json({ limit: '10mb' }));
  app.use(requestLogger);

  app.get('/health', async (_req, res) => {
    try {
      const integrity = await checkDatabaseIntegrity();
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
  apiV1.use('/family', requireAuth, createFamilyRouter());

  app.use('/api/v1', apiV1);

  app.use((req, _res, next) => {
    next(AppError.notFound(`Route ${req.method} ${req.originalUrl} not found`, 'ROUTE_NOT_FOUND'));
  });

  app.use(errorHandler);

  return app;
}
