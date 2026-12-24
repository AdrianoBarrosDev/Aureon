import { neonConfig } from '@neondatabase/serverless';
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient, type Prisma } from '@prisma/client';
import ws from 'ws';
import { env } from '../config/env.js';
import type { IntegrityCheckResult } from './types.js';

export type DbClient = PrismaClient | Prisma.TransactionClient;

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

export function shouldUseNeonAdapter(
  connectionString: string,
  adapterMode: 'auto' | 'neon' | 'pg' = env.DATABASE_ADAPTER,
): boolean {
  if (adapterMode === 'neon') {
    return true;
  }
  if (adapterMode === 'pg') {
    return false;
  }

  try {
    const { hostname } = new URL(connectionString);
    return hostname.endsWith('.neon.tech') || hostname.includes('neon.tech');
  } catch {
    return false;
  }
}

export function createPrismaClient(connectionString: string = env.DATABASE_URL): PrismaClient {
  if (shouldUseNeonAdapter(connectionString)) {
    neonConfig.webSocketConstructor = ws;
    const adapter = new PrismaNeon({ connectionString });
    return new PrismaClient({ adapter });
  }

  const adapter = new PrismaPg({ connectionString });
  return new PrismaClient({ adapter });
}

export const prisma: PrismaClient = globalForPrisma.prisma ?? createPrismaClient();

if (env.NODE_ENV !== 'production') {
  globalForPrisma.prisma = prisma;
}

export async function checkDatabaseIntegrity(
  client: DbClient = prisma,
): Promise<IntegrityCheckResult> {
  try {
    await client.$queryRaw`SELECT 1`;
    return { ok: true, details: ['ok'] };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Database check failed';
    return { ok: false, details: [message] };
  }
}

export async function runTransaction<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>,
  options?: { maxWait?: number; timeout?: number },
): Promise<T> {
  return prisma.$transaction(async (tx) => fn(tx), {
    maxWait: options?.maxWait ?? 10000,
    timeout: options?.timeout ?? 30000,
  });
}

export async function disconnectDatabase(): Promise<void> {
  await prisma.$disconnect();
}

/**
 * Normalizes a Date or string timestamp into an ISO-8601 string.
 */
export function toIsoString(value: Date | string): string {
  return value instanceof Date ? value.toISOString() : value;
}

export function toNullableIsoString(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return value instanceof Date ? value.toISOString() : value;
}

/**
 * Safely parses ISO-8601 or legacy SQLite `YYYY-MM-DD HH:MM:SS` timestamps into a Date.
 */
export function parseTimestamp(value: string | Date | null | undefined): Date {
  if (value instanceof Date) {
    return value;
  }
  if (!value || value.trim().length === 0) {
    return new Date();
  }
  const trimmed = value.trim();
  const normalized = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(trimmed)
    ? `${trimmed.replace(' ', 'T')}Z`
    : trimmed;
  const parsed = new Date(normalized);
  return Number.isNaN(parsed.getTime()) ? new Date() : parsed;
}

export function parseNullableTimestamp(value: string | Date | null | undefined): Date | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'string' && value.trim().length === 0) {
    return null;
  }
  return parseTimestamp(value);
}

/**
 * Formats a PostgreSQL DATE (`Date` at UTC midnight) or string back to `YYYY-MM-DD`.
 */
export function toNullableDateOnlyString(value: Date | string | null | undefined): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }
  return value.slice(0, 10);
}

/**
 * Parses a calendar date (`YYYY-MM-DD` or ISO string) into a UTC midnight `Date` for `@db.Date`.
 */
export function parseNullableDateOnly(value: string | Date | null | undefined): Date | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (value instanceof Date) {
    return value;
  }
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    return null;
  }
  const datePart = trimmed.slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return new Date(`${datePart}T00:00:00.000Z`);
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
