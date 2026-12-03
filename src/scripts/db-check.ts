// npm run db:check: checks the Supabase project from .env after applying migrations.
//   1. Supabase answers, the secret key works and the tables exist.
//   2. The seed can run twice without creating duplicates.
//   3. The publishable (anon) key can read nothing and write nothing (RLS).
// Run it once after applying the migrations and again after every schema change.
import { config } from '../config/index.ts';
import { customerOrderCountTask, joinsTopic, shopDataset } from '../db/seed-data.ts';
import { seedDatabase } from '../db/seed.ts';
import { supabase } from '../db/supabase.ts';
import { assertSupabaseReady, createSupabaseClient } from '../db/supabase-client.ts';

const TABLES = [
  'topics',
  'datasets',
  'tasks',
  'task_references',
  'submissions',
  'task_completions',
  'feedback',
  'hints',
  'student_task_progress',
];
const ANON_WRITE_PROBE = '__db_check_anon_write_probe__';

let failures = 0;

async function check(name: string, run: () => Promise<void>): Promise<void> {
  try {
    await run();
    console.log(`✔ ${name}`);
  } catch (error) {
    failures++;
    console.log(`✖ ${name}\n    ${error instanceof Error ? error.message : String(error)}`);
  }
}

async function countRows(table: string, filters: Record<string, string | number>): Promise<number> {
  let query = supabase.from(table).select('*', { count: 'exact', head: true });
  for (const [column, value] of Object.entries(filters)) query = query.eq(column, value);
  const { count, error } = await query;
  if (error) throw new Error(`${table}: ${error.message}`);
  return count ?? 0;
}

try {
  await assertSupabaseReady(supabase);
  console.log('✔ Supabase is reachable, the secret key works and the tables exist');
} catch (error) {
  console.log(`✖ ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
}

await check('the seed can run twice without creating duplicates', async () => {
  const first = await seedDatabase(supabase);
  const second = await seedDatabase(supabase);
  if (JSON.stringify(first) !== JSON.stringify(second)) {
    throw new Error(`ids changed: ${JSON.stringify(first)} → ${JSON.stringify(second)}`);
  }
  const counts = {
    datasets: await countRows('datasets', { name: shopDataset.name }),
    topics: await countRows('topics', { title: joinsTopic.title }),
    tasks: await countRows('tasks', { topic_id: first.topicId, title: customerOrderCountTask.title }),
    task_references: await countRows('task_references', { task_id: first.taskId }),
  };
  const duplicated = Object.entries(counts).filter(([, count]) => count !== 1);
  if (duplicated.length > 0) throw new Error(`expected 1 row each: ${JSON.stringify(counts)}`);
});

const publishableKey = config.supabase.publishableKey;
if (!publishableKey) {
  failures++;
  console.log('✖ RLS checks skipped: set SUPABASE_PUBLISHABLE_KEY in .env to run them');
} else {
  const anon = createSupabaseClient(config.supabase.url, publishableKey);

  await check('the publishable key cannot read any table or view', async () => {
    const readable: string[] = [];
    for (const table of TABLES) {
      const { data, error } = await anon.from(table).select('*').limit(1);
      // RLS without policies returns no rows; a permission error is also fine.
      if (!error && data.length > 0) readable.push(table);
    }
    if (readable.length > 0) throw new Error(`readable with the publishable key: ${readable.join(', ')}`);
  });

  await check('the publishable key cannot write', async () => {
    const { error } = await anon.from('topics').insert({ title: ANON_WRITE_PROBE });
    if (!error) {
      await supabase.from('topics').delete().eq('title', ANON_WRITE_PROBE);
      throw new Error('a row was inserted into topics with the publishable key (removed again)');
    }
  });
}

if (failures > 0) {
  console.log(`\n${failures} check(s) failed`);
  process.exitCode = 1;
} else {
  console.log('\nAll checks passed');
}
