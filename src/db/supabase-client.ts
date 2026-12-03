import { createClient, type SupabaseClient } from '@supabase/supabase-js';

export type { SupabaseClient };

/** A server-side client: no browser session handling, the key is sent on every request. */
export function createSupabaseClient(url: string, key: string): SupabaseClient {
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export class SupabaseUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SupabaseUnavailableError';
  }
}

/** Codes PostgREST/Postgres return when a table does not exist. */
const MISSING_TABLE_CODES = new Set(['PGRST205', '42P01']);

/**
 * Startup check: Supabase answers, the key is accepted and the migrations were applied.
 * Throws SupabaseUnavailableError with a message that says what to fix.
 * supabase-js retries network errors 3 times (1 s, 2 s, 4 s) unless `retry` is false.
 */
export async function assertSupabaseReady(
  client: SupabaseClient,
  { retry = true }: { retry?: boolean } = {},
): Promise<void> {
  const { error, status } = await client.from('topics').select('id').limit(1).retry(retry);
  if (!error) return;

  if (MISSING_TABLE_CODES.has(error.code)) {
    throw new SupabaseUnavailableError(
      'Supabase is reachable, but the tables are missing. Apply supabase/migrations first ' +
        '(`npx supabase db push`, or run the files in order in the SQL editor).',
    );
  }
  if (status === 401 || status === 403) {
    throw new SupabaseUnavailableError(
      `Supabase rejected the key (HTTP ${status}). Check SUPABASE_SECRET_KEY: it must be the ` +
        'secret (service_role) key, not the publishable (anon) key.',
    );
  }
  throw new SupabaseUnavailableError(
    `Supabase is not reachable or returned an error (HTTP ${status || 'none'}): ${error.message}. ` +
      'Check SUPABASE_URL and the network.',
  );
}
