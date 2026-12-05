import path from 'node:path';
import { env } from './env.js';

export const DATABASE_FILENAME = 'aureon.db';

export function getDatabasePath(dataDir: string = env.DATA_DIR): string {
  if (dataDir === ':memory:') {
    return ':memory:';
  }
  return path.resolve(dataDir, DATABASE_FILENAME);
}

export function getBackupsDir(
  backupsDir: string | undefined = env.BACKUPS_DIR,
  dataDir: string = env.DATA_DIR,
): string {
  if (backupsDir) {
    return path.resolve(backupsDir);
  }
  if (dataDir === ':memory:') {
    return path.resolve(process.cwd(), 'backups');
  }
  return path.resolve(path.dirname(path.resolve(dataDir)), 'backups');
}
