// Query execution: runs SQL on a task's dataset in the task's shared sandbox worker.
import { config } from '../../config/index.ts';
import { queryWorker } from './sandbox.thread.ts';
import { getTaskSandbox, newSandbox, prepareWorker, stopWorker, type Sandbox } from './sandbox.store.ts';
import type { ExecutedQuery } from './sandbox.types.ts';

export type { ExecutedQuery, ResultTable } from './sandbox.types.ts';
export { disposeAllSandboxes } from './sandbox.store.ts';

// Runs fn after the sandbox's previous query, since PGlite has a single connection.
function enqueue<T>(sandbox: Sandbox, fn: () => Promise<T>): Promise<T> {
  const result = sandbox.queue.then(fn);
  sandbox.queue = result.catch(() => undefined);
  return result;
}

// Runs one query, starting the worker if needed. After a timeout or crash a replacement starts at once.
async function runOnSandbox(sandbox: Sandbox, sql: string): Promise<ExecutedQuery> {
  const worker = await (sandbox.worker ?? prepareWorker(sandbox));
  const { result, workerAlive } = await queryWorker(worker, sql, config.sandbox.timeoutMs);
  if (!workerAlive) {
    void prepareWorker(sandbox);
  }
  return result;
}

// Runs sql on the dataset of the task. Throws 404 if the task does not exist.
export async function executeQuery(taskId: number, sql: string): Promise<ExecutedQuery> {
  const sandbox = await getTaskSandbox(taskId);
  // Set before and after, so the sweeper never drops a sandbox with a query in progress.
  sandbox.lastUsedAt = Date.now();
  try {
    return await enqueue(sandbox, () => runOnSandbox(sandbox, sql));
  } finally {
    sandbox.lastUsedAt = Date.now();
  }
}

// Runs sql in a one-off sandbox, e.g. the reference query of a task that is not saved yet.
export async function executeOnDataset(setupSql: string, sql: string): Promise<ExecutedQuery> {
  const sandbox = newSandbox(setupSql);
  try {
    return await runOnSandbox(sandbox, sql);
  } finally {
    stopWorker(sandbox);
  }
}
