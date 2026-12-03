import { customerOrderCountTask, joinsTopic, shopDataset } from './seed-data.ts';
import type { SupabaseClient } from './supabase-client.ts';

export interface SeedResult {
  datasetId: number;
  topicId: number;
  taskId: number;
}

/**
 * Inserts the seed content, or updates it if it already exists (matched by its natural
 * key), so running it again changes nothing and creates no duplicates.
 */
export async function seedDatabase(client: SupabaseClient): Promise<SeedResult> {
  const datasetId = await upsertReturningId(client, 'datasets', shopDataset, 'name');
  const topicId = await upsertReturningId(client, 'topics', joinsTopic, 'title');

  const { reference_query, ...task } = customerOrderCountTask;
  const taskId = await upsertReturningId(
    client,
    'tasks',
    { ...task, topic_id: topicId, dataset_id: datasetId },
    'topic_id,title',
  );

  const { error } = await client
    .from('task_references')
    .upsert({ task_id: taskId, reference_query }, { onConflict: 'task_id' });
  if (error) throw new Error(`Seeding task_references failed: ${error.message}`);

  return { datasetId, topicId, taskId };
}

async function upsertReturningId(
  client: SupabaseClient,
  table: string,
  row: Record<string, unknown>,
  onConflict: string,
): Promise<number> {
  const { data, error } = await client
    .from(table)
    .upsert(row, { onConflict })
    .select('id')
    .single<{ id: number }>();
  if (error) throw new Error(`Seeding ${table} failed: ${error.message}`);
  return data.id;
}
