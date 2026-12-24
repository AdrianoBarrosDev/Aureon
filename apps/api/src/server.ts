import type { Server } from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { checkDatabaseIntegrity, disconnectDatabase } from './database/prisma.js';
import { logger } from './middlewares/request-logger.js';

async function startServer(): Promise<void> {
  let server: Server | null = null;

  try {
    const integrity = await checkDatabaseIntegrity();
    if (!integrity.ok) {
      logger.fatal({ details: integrity.details }, 'Database health check failed on startup');
      await disconnectDatabase();
      process.exit(1);
    }

    const app = createApp();
    server = app.listen(env.PORT, () => {
      logger.info(
        {
          port: env.PORT,
          env: env.NODE_ENV,
        },
        'Aureon API server started',
      );
    });
  } catch (error) {
    logger.fatal({ err: error }, 'Failed to start Aureon API server');
    await disconnectDatabase();
    process.exit(1);
  }

  const shutdown = (signal: string): void => {
    logger.info({ signal }, 'Shutdown signal received, closing server gracefully');
    if (server) {
      server.close((err) => {
        if (err) {
          logger.error({ err }, 'Error while closing HTTP server');
        }
        void disconnectDatabase().finally(() => {
          logger.info('Database connection closed');
          process.exit(err ? 1 : 0);
        });
      });
    } else {
      void disconnectDatabase().finally(() => {
        process.exit(0);
      });
    }
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

void startServer();
