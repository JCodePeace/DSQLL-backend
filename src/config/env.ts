import { z } from 'zod';

/**
 * Environment schema. Each later phase adds its own group (Supabase, sandbox, LLM, ...).
 * This module has no side effects so it can be imported by tests.
 */
export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(0).max(65535).default(3000),

  // ---- Database ----
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/, error: 'must be a postgres:// URL' }),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(50).default(5),

  // ---- Sandbox limits (PGlite) ----
  SANDBOX_TIMEOUT_MS: z.coerce.number().int().min(100).max(60_000).default(3000),
  SANDBOX_MAX_ROWS: z.coerce.number().int().min(1).max(100_000).default(1000),
  SANDBOX_IDLE_TTL_MIN: z.coerce.number().int().min(1).default(15),
  ERROR_MESSAGE_MAX_LENGTH: z.coerce.number().int().min(50).max(10_000).default(500),
});

export type Env = z.infer<typeof envSchema>;

export interface Config {
  nodeEnv: Env['NODE_ENV'];
  isProduction: boolean;
  port: number;
  database: { url: string; poolMax: number };
  sandbox: { timeoutMs: number; maxRows: number; idleTtlMs: number; errorMessageMaxLength: number };
}

export class EnvValidationError extends Error {
  readonly issues: string[];

  constructor(issues: string[]) {
    super(`Invalid environment configuration:\n  - ${issues.join('\n  - ')}`);
    this.name = 'EnvValidationError';
    this.issues = issues;
  }
}

/** Validates raw environment variables and maps them to the typed config object. */
export function parseEnv(source: Record<string, string | undefined>): Config {
  // An empty value in .env (`KEY=`) means "not set", so defaults apply.
  const cleaned = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== undefined && value.trim() !== ''),
  );

  const result = envSchema.safeParse(cleaned);
  if (!result.success) {
    throw new EnvValidationError(
      result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`),
    );
  }

  const env = result.data;
  return {
    nodeEnv: env.NODE_ENV,
    isProduction: env.NODE_ENV === 'production',
    port: env.PORT,
    database: { url: env.DATABASE_URL, poolMax: env.DATABASE_POOL_MAX },
    sandbox: {
      timeoutMs: env.SANDBOX_TIMEOUT_MS,
      maxRows: env.SANDBOX_MAX_ROWS,
      idleTtlMs: env.SANDBOX_IDLE_TTL_MIN * 60_000,
      errorMessageMaxLength: env.ERROR_MESSAGE_MAX_LENGTH,
    },
  };
}
