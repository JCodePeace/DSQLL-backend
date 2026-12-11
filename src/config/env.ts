import { z } from 'zod';

const REASONING_EFFORTS = ['none', 'minimal', 'low', 'medium', 'high', 'xhigh', 'max'] as const;
const VENICE_BASE_URL = 'https://api.venice.ai/api/v1';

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

  // ---- LLM ----
  LLM_PROVIDER: z.enum(['venice', 'openai-compatible']).default('venice'),
  LLM_API_KEY: z.string().min(1),
  LLM_BASE_URL: z.url({ protocol: /^https?$/ }).optional(),
  LLM_MODEL: z.string().min(1),
  LLM_MAX_COMPLETION_TOKENS: z.coerce.number().int().min(1).default(16_000),
  LLM_REASONING_EFFORT: z.enum(REASONING_EFFORTS).optional(),
  LLM_TEMPERATURE: z.coerce.number().min(0).max(2).optional(),
  LLM_TIMEOUT_MS: z.coerce.number().int().min(1000).default(60_000),
  LLM_MAX_RETRIES: z.coerce.number().int().min(0).max(10).default(2),
  ENABLE_LLM_TEXT_ENDPOINT: z.stringbool().default(false),

  // ---- Feedback and hints ----
  MAX_HINT_LEVEL: z.coerce.number().int().min(1).max(10).default(4),
  FEEDBACK_HINT_RATE_LIMIT_PER_MIN: z.coerce.number().int().min(1).default(5),
});

export type Env = z.infer<typeof envSchema>;

export type ReasoningEffort = (typeof REASONING_EFFORTS)[number];

export interface Config {
  nodeEnv: Env['NODE_ENV'];
  isProduction: boolean;
  port: number;
  database: { url: string; poolMax: number };
  sandbox: { timeoutMs: number; maxRows: number; idleTtlMs: number; errorMessageMaxLength: number };
  llm: {
    provider: Env['LLM_PROVIDER'];
    apiKey: string;
    baseUrl: string;
    model: string;
    maxCompletionTokens: number;
    reasoningEffort?: ReasoningEffort;
    temperature?: number;
    timeoutMs: number;
    maxRetries: number;
  };
  enableLlmTextEndpoint: boolean;
  feedbackHint: { maxHintLevel: number; rateLimitPerMin: number };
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
  if (env.LLM_PROVIDER === 'openai-compatible' && !env.LLM_BASE_URL) {
    throw new EnvValidationError(['LLM_BASE_URL: required when LLM_PROVIDER is openai-compatible']);
  }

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
    llm: {
      provider: env.LLM_PROVIDER,
      apiKey: env.LLM_API_KEY,
      baseUrl: env.LLM_BASE_URL ?? VENICE_BASE_URL,
      model: env.LLM_MODEL,
      maxCompletionTokens: env.LLM_MAX_COMPLETION_TOKENS,
      reasoningEffort: env.LLM_REASONING_EFFORT,
      temperature: env.LLM_TEMPERATURE,
      timeoutMs: env.LLM_TIMEOUT_MS,
      maxRetries: env.LLM_MAX_RETRIES,
    },
    enableLlmTextEndpoint: env.ENABLE_LLM_TEXT_ENDPOINT,
    feedbackHint: {
      maxHintLevel: env.MAX_HINT_LEVEL,
      rateLimitPerMin: env.FEEDBACK_HINT_RATE_LIMIT_PER_MIN,
    },
  };
}
