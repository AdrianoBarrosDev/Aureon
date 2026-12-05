export interface MigrationRecord {
  id: number;
  name: string;
  applied_at: string;
}

export interface IntegrityCheckResult {
  ok: boolean;
  details: string[];
}

export interface MigrationResult {
  applied: string[];
  skipped: string[];
}
