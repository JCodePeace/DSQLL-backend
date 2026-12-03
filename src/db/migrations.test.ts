import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { after, before, describe, it } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { customerOrderCountTask, shopDataset } from './seed-data.ts';

/**
 * Checks the SQL files offline on a real Postgres (PGlite). Supabase-only behaviour
 * (the anon key, the REST API) is covered by the integration test in supabase.int.ts.
 */
const migrationsDir = new URL('../../supabase/migrations/', import.meta.url);

function migrationFiles(): string[] {
  return readdirSync(migrationsDir)
    .filter((name) => name.endsWith('.sql'))
    .toSorted();
}

describe('supabase/migrations', () => {
  let db: PGlite;

  before(async () => {
    db = new PGlite();
    for (const file of migrationFiles()) {
      await db.exec(readFileSync(new URL(file, migrationsDir), 'utf8'));
    }
  });

  after(async () => {
    await db.close();
  });

  it('use Supabase CLI file names (<timestamp>_<name>.sql)', () => {
    for (const file of migrationFiles()) assert.match(file, /^\d{14}_[a-z0-9_]+\.sql$/);
  });

  it('enable row level security on every table', async () => {
    const { rows } = await db.query<{ relname: string; relrowsecurity: boolean }>(
      `SELECT relname, relrowsecurity FROM pg_class
        WHERE relnamespace = 'public'::regnamespace AND relkind = 'r' ORDER BY relname`,
    );
    assert.equal(rows.length, 8);
    for (const row of rows) assert.equal(row.relrowsecurity, true, `${row.relname} has RLS off`);
  });

  it('create the progress view with security_invoker', async () => {
    const { rows } = await db.query<{ reloptions: string[] | null }>(
      `SELECT reloptions FROM pg_class WHERE relname = 'student_task_progress'`,
    );
    assert.deepEqual(rows[0]?.reloptions, ['security_invoker=true']);
  });

  it('keep the reference query out of the tasks table', async () => {
    const { rows } = await db.query<{ column_name: string }>(
      `SELECT column_name FROM information_schema.columns WHERE table_name = 'tasks'`,
    );
    assert.ok(!rows.some((row) => row.column_name.includes('reference')));
  });

  it('count attempts, hints and explanations in the progress view', async () => {
    await db.exec(`
      INSERT INTO topics (title) VALUES ('t');
      INSERT INTO datasets (name, setup_sql) VALUES ('d', 'SELECT 1');
      INSERT INTO tasks (topic_id, dataset_id, title, description) VALUES (1, 1, 'task', 'desc');
      INSERT INTO submissions (task_id, student_id, query, status, reference_result) VALUES
        (1, 's1', 'q1', 'mismatch', '{}'), (1, 's1', 'q2', 'match', '{}'),
        (1, 's2', 'q3', 'error', '{}');
      INSERT INTO hints (task_id, student_id, level, content, blocked, provider, model) VALUES
        (1, 's1', 1, 'h1', false, 'p', 'm'), (1, 's1', 2, 'h2', false, 'p', 'm'),
        (1, 's1', 2, 'leak', true, 'p', 'm');
      INSERT INTO feedback (task_id, student_id, submission_id, content, provider, model) VALUES
        (1, 's1', 1, 'f1', 'p', 'm');
    `);
    const { rows } = await db.query<Record<string, unknown>>(
      `SELECT student_id, attempts::int, solved, hints_used::int, explanations_used::int
         FROM student_task_progress ORDER BY student_id`,
    );
    assert.deepEqual(rows, [
      { student_id: 's1', attempts: 2, solved: true, hints_used: 2, explanations_used: 1 },
      { student_id: 's2', attempts: 1, solved: false, hints_used: 0, explanations_used: 0 },
    ]);
  });

  it('reject a duplicate task title within a topic (the seed upserts on it)', async () => {
    await assert.rejects(
      db.exec(`INSERT INTO tasks (topic_id, dataset_id, title, description) VALUES (1, 1, 'task', 'x')`),
      /duplicate key/,
    );
  });
});

describe('seed dataset and task', () => {
  let db: PGlite;

  before(async () => {
    db = new PGlite();
    await db.exec(shopDataset.setup_sql);
  });

  after(async () => {
    await db.close();
  });

  it('the reference query returns every customer, including those without orders', async () => {
    const { rows } = await db.query<{ customer_name: string; order_count: number }>(
      customerOrderCountTask.reference_query,
    );
    assert.equal(rows.length, 8);
    assert.ok(rows.some((row) => Number(row.order_count) === 0));
  });

  it('the INNER JOIN mistake from article 3 gives a different result', async () => {
    const { rows } = await db.query(
      `SELECT c.name AS customer_name, COUNT(o.id) AS order_count
         FROM customers c JOIN orders o ON o.customer_id = c.id
        GROUP BY c.id, c.name`,
    );
    assert.equal(rows.length, 5);
  });
});
