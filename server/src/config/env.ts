import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  MONGO_URI: z.string().min(1, 'MONGO_URI is required'),
  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  CLIENT_ORIGIN: z.url().default('http://localhost:5173'),
});

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(raw: NodeJS.ProcessEnv = process.env): AppEnv {
  const parsed = envSchema.safeParse(raw);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.') || 'env'}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${details}`);
  }

  if (
    parsed.data.NODE_ENV === 'production' &&
    (parsed.data.JWT_SECRET.length < 32 ||
      parsed.data.JWT_SECRET === 'CHANGE_ME_generate_with_openssl_rand_hex_32' ||
      parsed.data.JWT_SECRET === 'splitspace-dev-secret-change-in-production-min-32-chars' ||
      parsed.data.JWT_SECRET.toLowerCase().includes('change'))
  ) {
    throw new Error('Invalid environment configuration: JWT_SECRET must be a private production secret');
  }

  return parsed.data;
}
