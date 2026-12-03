// npm run db:seed: inserts the seed content into the Supabase project from .env.
import { seedDatabase } from '../db/seed.ts';
import { supabase } from '../db/supabase.ts';
import { assertSupabaseReady } from '../db/supabase-client.ts';

try {
  await assertSupabaseReady(supabase);
  const result = await seedDatabase(supabase);
  console.log(
    `Seed done: dataset ${result.datasetId}, topic ${result.topicId}, task ${result.taskId}`,
  );
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
