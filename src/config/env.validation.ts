import { z } from 'zod';

const booleanFromString = z
  .union([z.boolean(), z.string()])
  .transform((value) => {
    if (typeof value === 'boolean') {
      return value;
    }
    return value.toLowerCase() === 'true' || value === '1';
  });

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  APP_NAME: z.string().min(1).default('mdm-archivo-backend'),
  CORS_ORIGINS: z.string().default('http://localhost:5173,http://localhost:3000'),

  DATABASE_URL: z.string().url('DATABASE_URL debe ser una URL válida de PostgreSQL'),

  REDIS_HOST: z.string().min(1).default('localhost'),
  REDIS_PORT: z.coerce.number().int().min(1).max(65535).default(6379),

  MINIO_ROOT_USER: z.string().min(1).default('minioadmin'),
  MINIO_ROOT_PASSWORD: z.string().min(1).default('minioadmin_marcona_2026'),
  MINIO_ENDPOINT: z.string().min(1).default('localhost'),
  MINIO_PORT: z.coerce.number().int().min(1).max(65535).default(9000),
  MINIO_USE_SSL: booleanFromString.default(false),
  MINIO_BUCKET: z.string().min(1).default('marcona-archivo'),
  MINIO_PUBLIC_URL: z.string().url().default('http://localhost:9000'),
  MAX_FILE_SIZE_MB: z.coerce.number().int().min(1).max(500).default(50),
  PRESIGNED_URL_EXPIRES_SECONDS: z.coerce.number().int().min(30).max(86400).default(300),

  TIKA_URL: z.string().url().default('http://localhost:9998'),
  TIKA_TIMEOUT_MS: z.coerce.number().int().min(1000).max(300000).default(60000),
  OCR_WORKER_EMBEDDED: booleanFromString.default(true),
  OCR_WORKER_CONCURRENCY: z.coerce.number().int().min(1).max(32).default(2),
  OCR_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(3),
  OCR_PDF_MIN_NATIVE_CHARS: z.coerce.number().int().min(1).max(1000).default(30),

  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET debe tener al menos 32 caracteres'),
  JWT_REFRESH_SECRET: z
    .string()
    .min(32, 'JWT_REFRESH_SECRET debe tener al menos 32 caracteres'),
  JWT_ACCESS_EXPIRES_IN: z.string().min(2).default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().min(2).default('7d'),

  SEED_ADMIN_PASSWORD: z.string().min(8).optional(),
}).refine((data) => data.JWT_ACCESS_SECRET !== data.JWT_REFRESH_SECRET, {
  message: 'JWT_REFRESH_SECRET debe ser distinto a JWT_ACCESS_SECRET',
  path: ['JWT_REFRESH_SECRET'],
});

export type EnvConfig = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): EnvConfig {
  const result = envSchema.safeParse(config);

  if (!result.success) {
    const formattedErrors = result.error.issues
      .map((issue) => `${issue.path.join('.') || 'ENV'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Error de validación de variables de entorno: ${formattedErrors}`);
  }

  return result.data;
}
