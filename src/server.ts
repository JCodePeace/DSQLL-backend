import { createApp } from './app.ts';
import { config } from './config/index.ts';
import { supabase } from './db/supabase.ts';
import { assertSupabaseReady } from './db/supabase-client.ts';

// The server only starts if Supabase answers and the migrations were applied.
try {
  await assertSupabaseReady(supabase);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}

const app = createApp();

const server = app.listen(config.port, (error?: Error) => {
  if (error) {
    console.error(`Could not start the server on port ${config.port}:`, error.message);
    process.exit(1);
  }
  console.log(`Server listening on http://localhost:${config.port} (${config.nodeEnv})`);
});

function shutdown(signal: string): void {
  console.log(`${signal} received, closing the server`);
  server.close(() => process.exit(0));
  // Do not hang forever on open keep-alive connections.
  setTimeout(() => process.exit(0), 5000).unref();
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
