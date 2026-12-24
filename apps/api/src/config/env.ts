import dotenv from 'dotenv';
import { z } from 'zod';

dotenv.config();

const DEFAULT_LOCAL_DATABASE_URL =
  'postgresql://aureon:aureon@localhost:5433/aureon?schema=public';

const emptyStringToUndefined = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    DATABASE_URL: z.preprocess(
      emptyStringToUndefined,
      z.string().trim().min(1).default(DEFAULT_LOCAL_DATABASE_URL),
    ),
    DIRECT_URL: z.preprocess(emptyStringToUndefined, z.string().trim().min(1).optional()),
    DATABASE_ADAPTER: z.preprocess(
      emptyStringToUndefined,
      z.enum(['auto', 'neon', 'pg']).default('auto'),
    ),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    AUTH_JWT_SECRET: z.preprocess(emptyStringToUndefined, z.string().trim().min(32).optional()),
    AUTH_SESSION_TTL_HOURS: z.preprocess(
      emptyStringToUndefined,
      z.coerce.number().int().positive().default(168),
    ),
    COOKIE_SECURE: z.preprocess(
      emptyStringToUndefined,
      z.enum(['auto', 'true', 'false']).default('auto'),
    ),
    CORS_ALLOWED_ORIGINS: z.preprocess(emptyStringToUndefined, z.string().trim().optional()),
    ALLOWED_HOSTS: z.preprocess(emptyStringToUndefined, z.string().trim().optional()),
  })
  .superRefine((data, ctx) => {
    if (data.NODE_ENV === 'production' && !data.AUTH_JWT_SECRET) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['AUTH_JWT_SECRET'],
        message: 'AUTH_JWT_SECRET (mínimo 32 caracteres) é obrigatório em produção.',
      });
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:', parsed.error.flatten().fieldErrors);
  throw new Error('Invalid environment variables');
}

export const env = parsed.data;
export type Env = z.infer<typeof envSchema>;
