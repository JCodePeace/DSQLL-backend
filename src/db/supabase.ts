import { config } from '../config/index.ts';
import { createSupabaseClient } from './supabase-client.ts';

/** The application's Supabase client, authenticated with the secret key. Server side only. */
export const supabase = createSupabaseClient(config.supabase.url, config.supabase.secretKey);
