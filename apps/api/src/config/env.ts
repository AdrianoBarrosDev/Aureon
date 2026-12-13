import dotenv from 'dotenv';
import path from 'node:path';
import { z } from 'zod';

dotenv.config();

const emptyStringToUndefined = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATA_DIR: z.string().trim().min(1).default(path.resolve(process.cwd(), 'data')),
  BACKUPS_DIR: z.preprocess(emptyStringToUndefined, z.string().trim().min(1).optional()),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
  AUTH_JWT_SECRET: z.preprocess(emptyStringToUndefined, z.string().trim().min(32).optional()),
  AUTH_SESSION_TTL_HOURS: z.preprocess(
    emptyStringToUndefined,
    z.coerce.number().int().positive().default(168),
  ),
  COOKIE_SECURE: z.preprocess(
    emptyStringToUndefined,
    z.enum(['auto', 'true', 'false']).default('auto'),
  ),
  LOCAL_MIGRATIONS_DIR: z.preprocess(emptyStringToUndefined, z.string().trim().min(1).optional()),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  throw new Error('Invalid environment variables');
}

export const env = parsed.data;
export type Env = z.infer<typeof envSchema>;
