import fs from 'node:fs';
import path from 'node:path';
import { AppError } from '../../../core/errors/app-error.js';
import {
  checkDatabaseIntegrity,
  closeDatabase,
  createDatabaseConnection,
  getActiveDatabasePath,
  setDatabase,
} from '../../../database/connection.js';
import { runMigrations } from '../../../database/migrator.js';
import { logger } from '../../../middlewares/request-logger.js';
import type { RestoreResult } from '../types/index.js';
import {
  BackupService,
  sanitizeBackupFilename,
  verifySqliteFileIntegrity,
} from './backup.service.js';

function removeWalSidecars(dbPath: string): void {
  for (const suffix of ['-wal', '-shm']) {
    const sidecarPath = `${dbPath}${suffix}`;
    if (fs.existsSync(sidecarPath)) {
      fs.unlinkSync(sidecarPath);
    }
  }
}

export class RestoreService {
  constructor(
    private readonly backupService: BackupService = new BackupService(),
    private readonly postRestoreIntegrityCheck: typeof checkDatabaseIntegrity = checkDatabaseIntegrity,
  ) {}

  restoreFromBackup(filename: string, confirm: boolean): RestoreResult {
    if (confirm !== true) {
      throw AppError.badRequest(
        'Confirmação explícita (confirm: true) é obrigatória para restaurar o banco.',
        'RESTORE_CONFIRMATION_REQUIRED',
      );
    }

    const safeFilename = sanitizeBackupFilename(filename);
    const backupsDir = this.backupService.getBackupsDirectory();
    const sourceBackupPath = path.join(backupsDir, safeFilename);

    if (!fs.existsSync(sourceBackupPath)) {
      throw AppError.notFound(
        `Arquivo de backup '${safeFilename}' não encontrado.`,
        'BACKUP_NOT_FOUND',
      );
    }

    const stats = fs.statSync(sourceBackupPath);
    if (stats.size <= 0) {
      throw AppError.badRequest(
        `Arquivo de backup '${safeFilename}' está vazio ou inválido.`,
        'INVALID_BACKUP_FILE',
      );
    }

    const dbPath = getActiveDatabasePath();
    if (dbPath === ':memory:') {
      throw AppError.badRequest(
        'Restauração física não é suportada para banco em memória.',
        'RESTORE_UNSUPPORTED_STORAGE',
      );
    }

    // Pre-validate source backup in read-only mode before touching active database
    const preCheck = verifySqliteFileIntegrity(sourceBackupPath);
    if (!preCheck.ok) {
      throw AppError.badRequest(
        `Arquivo de backup '${safeFilename}' falhou na verificação de integridade.`,
        'CORRUPTED_BACKUP_FILE',
        preCheck.details,
      );
    }

    // Create automatic preventive safety backup before closing/replacing active DB
    const safetyBackup = this.backupService.createPhysicalBackup('pre-restore-safety-backup');
    const safetyBackupPath = path.join(backupsDir, safetyBackup.filename);

    closeDatabase();

    try {
      removeWalSidecars(dbPath);
      fs.copyFileSync(sourceBackupPath, dbPath);
      removeWalSidecars(dbPath);

      const reopenedDb = createDatabaseConnection(dbPath);
      setDatabase(reopenedDb, dbPath);

      const postCheck = this.postRestoreIntegrityCheck(reopenedDb);
      if (!postCheck.ok) {
        throw new Error(`Post-restore integrity check failed: ${postCheck.details.join('; ')}`);
      }

      runMigrations(reopenedDb);

      logger.info(
        { restoredFrom: safeFilename, safetyBackup: safetyBackup.filename },
        'Database restored successfully',
      );

      return {
        restoredFrom: safeFilename,
        safetyBackup: safetyBackup.filename,
        integrity: 'ok',
        restoredAt: new Date().toISOString(),
      };
    } catch (error) {
      logger.error(
        { err: error, restoredFrom: safeFilename, safetyBackup: safetyBackup.filename },
        'Database restore failed; rolling back to preventive safety backup',
      );

      closeDatabase();
      try {
        removeWalSidecars(dbPath);
        fs.copyFileSync(safetyBackupPath, dbPath);
        removeWalSidecars(dbPath);
        const recoveredDb = createDatabaseConnection(dbPath);
        setDatabase(recoveredDb, dbPath);
      } catch (rollbackError) {
        logger.fatal(
          { err: rollbackError, safetyBackup: safetyBackup.filename },
          'Critical failure while rolling back to preventive safety backup',
        );
      }

      throw AppError.internal(
        'Falha ao restaurar banco de dados. O backup preventivo foi restaurado.',
        'RESTORE_FAILED_ROLLED_BACK',
      );
    }
  }
}
