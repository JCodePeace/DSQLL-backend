// One task sandbox: in-memory PGlite with the task's dataset, in its own thread.
// PGlite ignores statement_timeout and blocks its thread, so the main thread kills this worker on timeout.
import { parentPort, workerData } from 'node:worker_threads';
import { PGlite, types } from '@electric-sql/pglite';
import type { ExecutedQuery, WorkerMessage, WorkerRequest, WorkerSetup } from './sandbox.types.ts';

if (!parentPort) {
  throw new Error('sandbox.worker.ts must run as a worker thread');
}
const port = parentPort;
const setup = workerData as WorkerSetup;

const keepText = (value: string): string => value;

// Temporal types and bytea keep the PostgreSQL text form; int8 is a number only when exact.
const parsers = {
  [types.DATE]: keepText,
  [types.TIME]: keepText,
  [types.TIMETZ]: keepText,
  [types.TIMESTAMP]: keepText,
  [types.TIMESTAMPTZ]: keepText,
  [types.INTERVAL]: keepText,
  [types.BYTEA]: keepText,
  [types.INT8]: (value: string): number | string => {
    const parsed = Number(value);
    return Number.isSafeInteger(parsed) ? parsed : value;
  },
};

// Converts what the parsers miss (arrays of dates, NaN, bigint) into JSON values.
function toJsonSafe(value: unknown): unknown {
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value === 'bigint') {
    return value.toString();
  }
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : String(value);
  }
  if (typeof value !== 'object') {
    return value;
  }
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? String(value) : value.toISOString();
  }
  if (value instanceof Uint8Array) {
    return `\\x${Buffer.from(value).toString('hex')}`;
  }
  if (Array.isArray(value)) {
    return value.map(toJsonSafe);
  }
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, toJsonSafe(item)]));
}

function truncate(text: string, maxLength: number): string {
  return text.length <= maxLength ? text : `${text.slice(0, maxLength - 3)}...`;
}

// Error message with the PostgreSQL HINT appended as psql shows it, plus the error position.
function toQueryError(error: unknown): ExecutedQuery {
  if (!(error instanceof Error)) {
    return { isError: true, error: 'Unknown error' };
  }
  const { hint, position } = error as Error & { hint?: string; position?: string };
  const message = hint ? `${error.message}\nHINT: ${hint}` : error.message;
  const parsedPosition = Number(position);
  return {
    isError: true,
    error: truncate(message, setup.errorMessageMaxLength),
    ...(Number.isInteger(parsedPosition) && parsedPosition > 0 ? { position: parsedPosition } : {}),
  };
}

// Runs one statement read-only; ROLLBACK undoes the rest, DEALLOCATE ALL clears non-transactional PREPARE.
async function runQuery(db: PGlite, sql: string): Promise<ExecutedQuery> {
  const statement = sql.replace(/[\s;]+$/u, '');
  await db.exec('BEGIN READ ONLY');
  try {
    const result = await db.query<unknown[]>(statement, [], { rowMode: 'array' });
    const { rows } = result;
    return {
      isError: false,
      columns: result.fields.map((field) => field.name),
      rows: rows.slice(0, setup.maxRows).map((row) => row.map(toJsonSafe)),
      rowCount: rows.length,
      truncated: rows.length > setup.maxRows,
    };
  } catch (error) {
    return toQueryError(error);
  } finally {
    // After a student COMMIT there is no transaction left and ROLLBACK only warns.
    await db.exec('ROLLBACK; DEALLOCATE ALL');
  }
}

async function main(): Promise<void> {
  const db = await PGlite.create({ parsers });
  try {
    await db.exec(setup.setupSql);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    port.postMessage({ type: 'setup-failed', message } satisfies WorkerMessage);
    return;
  }

  port.on('message', async ({ sql }: WorkerRequest) => {
    let result: ExecutedQuery;
    try {
      result = await runQuery(db, sql);
    } catch (error) {
      result = toQueryError(error);
    }
    port.postMessage({ type: 'result', result } satisfies WorkerMessage);
  });
  port.postMessage({ type: 'ready' } satisfies WorkerMessage);
}

await main();
