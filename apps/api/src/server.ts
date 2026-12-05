import type { Server } from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { checkDatabaseIntegrity, closeDatabase, getDatabase } from './database/connection.js';
import { runMigrations } from './database/migrator.js';
import { logger } from './middlewares/request-logger.js';

function startServer(): void {
  let server: Server | null = null;

  try {
    const db = getDatabase();
    const migrationResult = runMigrations(db);
    logger.info(
      {
        applied: migrationResult.applied,
        skipped: migrationResult.skipped,
      },
      'Database migrations completed',
    );

    const integrity = checkDatabaseIntegrity(db);
    if (!integrity.ok) {
      logger.fatal({ details: integrity.details }, 'Database integrity check failed on startup');
      closeDatabase();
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
    closeDatabase();
    process.exit(1);
  }

  const shutdown = (signal: string): void => {
    logger.info({ signal }, 'Shutdown signal received, closing server gracefully');
    if (server) {
      server.close((err) => {
        if (err) {
          logger.error({ err }, 'Error while closing HTTP server');
        }
        closeDatabase();
        logger.info('Database connection closed');
        process.exit(err ? 1 : 0);
      });
    } else {
      closeDatabase();
      process.exit(0);
    }
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer();
