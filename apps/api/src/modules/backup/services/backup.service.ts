import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { getBackupsDir } from '../../../config/database.js';
import { AppError } from '../../../core/errors/app-error.js';
import {
  checkDatabaseIntegrity,
  getActiveDatabasePath,
  getDatabase,
} from '../../../database/connection.js';
import type { BackupInfo, BackupListResponse, BackupManifest } from '../types/index.js';

export function formatBackupTimestamp(date: Date = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const min = pad(date.getMinutes());
  const ss = pad(date.getSeconds());
  return `${yyyy}-${mm}-${dd}-${hh}${min}${ss}`;
}

export function computeFileSha256(filePath: string): string {
  const hash = crypto.createHash('sha256');
  const buffer = fs.readFileSync(filePath);
  hash.update(buffer);
  return hash.digest('hex');
}

export function sanitizeBackupFilename(filename: string): string {
  const base = path.basename(filename);
  if (
    !filename ||
    base !== filename ||
    filename.includes('..') ||
    filename.includes('/') ||
    filename.includes('\\') ||
    !filename.endsWith('.db')
  ) {
    throw AppError.badRequest(
      'Nome de arquivo de backup inválido. Informe apenas o nome de um arquivo .db.',
      'INVALID_BACKUP_FILENAME',
    );
  }
  return base;
}

export function verifySqliteFileIntegrity(filePath: string): { ok: boolean; details: string[] } {
  let readonlyDb: DatabaseSync | null = null;
  try {
    readonlyDb = new DatabaseSync(filePath, { readOnly: true });
    return checkDatabaseIntegrity(readonlyDb);
  } catch (error) {
    return {
      ok: false,
      details: [error instanceof Error ? error.message : 'Failed to open SQLite file'],
    };
  } finally {
    if (readonlyDb) {
      try {
        readonlyDb.close();
      } catch {
        // Ignore close errors on already-failed handles
      }
    }
  }
}

export class BackupService {
  constructor(private readonly customBackupsDir?: string) {}

  getBackupsDirectory(): string {
    return this.customBackupsDir ? path.resolve(this.customBackupsDir) : getBackupsDir();
  }

  private ensureBackupsDirectory(): string {
    const dir = this.getBackupsDirectory();
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    return dir;
  }

  private generateUniqueFilename(backupsDir: string, prefix: string): string {
    const baseTimestamp = formatBackupTimestamp();
    let candidate = `${prefix}-${baseTimestamp}.db`;
    let counter = 1;
    while (fs.existsSync(path.join(backupsDir, candidate))) {
      candidate = `${prefix}-${baseTimestamp}-${counter}.db`;
      counter += 1;
    }
    return candidate;
  }

  createPhysicalBackup(prefix: string = 'backup'): BackupInfo {
    const db = getDatabase();
    const dbPath = getActiveDatabasePath();

    if (dbPath === ':memory:' || !fs.existsSync(dbPath)) {
      throw AppError.badRequest(
        'Backup físico não é suportado para banco em memória ou arquivo inexistente.',
        'BACKUP_UNSUPPORTED_STORAGE',
      );
    }

    const backupsDir = this.ensureBackupsDirectory();
    const filename = this.generateUniqueFilename(backupsDir, prefix);
    const destPath = path.join(backupsDir, filename);

    // Flush WAL frames into the main database file so the copy is self-contained and consistent
    db.exec('PRAGMA wal_checkpoint(TRUNCATE);');

    fs.copyFileSync(dbPath, destPath);

    const stats = fs.statSync(destPath);
    const sha256 = computeFileSha256(destPath);
    const integrity = verifySqliteFileIntegrity(destPath);
    const integrityStatus: 'ok' | 'failed' = integrity.ok ? 'ok' : 'failed';
    const createdAt = new Date().toISOString();

    const manifest: BackupManifest = {
      version: '1.0',
      appVersion: '3.0',
      filename,
      createdAt,
      sizeBytes: stats.size,
      sha256,
      integrityStatus,
    };

    const metaPath = destPath.replace(/\.db$/, '.meta.json');
    fs.writeFileSync(metaPath, JSON.stringify(manifest, null, 2), 'utf-8');

    return {
      filename,
      createdAt,
      sizeBytes: stats.size,
      sha256,
      integrityStatus,
      isSafetyBackup: prefix.startsWith('pre-restore-safety-backup'),
      hasManifest: true,
    };
  }

  listBackups(): BackupListResponse {
    const backupsDir = this.getBackupsDirectory();
    if (!fs.existsSync(backupsDir)) {
      return { backups: [], lastBackupAt: null };
    }

    const entries = fs.readdirSync(backupsDir);
    const dbFiles = entries.filter((entry) => entry.endsWith('.db'));

    const backups: BackupInfo[] = dbFiles.map((filename) => {
      const fullPath = path.join(backupsDir, filename);
      const stats = fs.statSync(fullPath);
      const metaPath = fullPath.replace(/\.db$/, '.meta.json');

      let manifest: Partial<BackupManifest> | null = null;
      if (fs.existsSync(metaPath)) {
        try {
          manifest = JSON.parse(fs.readFileSync(metaPath, 'utf-8')) as Partial<BackupManifest>;
        } catch {
          manifest = null;
        }
      }

      return {
        filename,
        createdAt: manifest?.createdAt ?? stats.mtime.toISOString(),
        sizeBytes: manifest?.sizeBytes ?? stats.size,
        sha256: manifest?.sha256 ?? null,
        integrityStatus: manifest?.integrityStatus ?? 'unknown',
        isSafetyBackup: filename.startsWith('pre-restore-safety-backup'),
        hasManifest: manifest !== null,
      };
    });

    backups.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    const lastRegularBackup = backups.find((b) => !b.isSafetyBackup) ?? backups[0] ?? null;

    return {
      backups,
      lastBackupAt: lastRegularBackup ? lastRegularBackup.createdAt : null,
    };
  }

  getBackupFilePath(filename: string): string {
    const safeName = sanitizeBackupFilename(filename);
    const fullPath = path.join(this.getBackupsDirectory(), safeName);

    if (!fs.existsSync(fullPath)) {
      throw AppError.notFound(`Arquivo de backup '${safeName}' não encontrado.`, 'BACKUP_NOT_FOUND');
    }

    return fullPath;
  }
}
