// Worker creation: starts a sandbox worker thread and sends it one query at a time.
import { once } from 'node:events';
import { Worker } from 'node:worker_threads';
import { AppError } from '../../utils/app-error.ts';
import type { ExecutedQuery, WorkerMessage, WorkerRequest, WorkerSetup } from './sandbox.types.ts';

const WORKER_URL = new URL('./sandbox.worker.ts', import.meta.url);
// Starting PGlite and loading the dataset; not part of the query time limit.
const SETUP_TIMEOUT_MS = 30_000;
// JS heap only; PGlite's WebAssembly memory is not counted.
const WORKER_HEAP_MB = 256;

export interface QueryOutcome {
  result: ExecutedQuery;
  // False after a timeout or crash: the worker is terminated and must be replaced.
  workerAlive: boolean;
}

// Waits for the next message; throws on timeout or when the worker reports an error.
async function nextMessage(worker: Worker, timeoutMs: number): Promise<WorkerMessage> {
  const [message] = await once(worker, 'message', { signal: AbortSignal.timeout(timeoutMs) });
  return message as WorkerMessage;
}

// Starts a worker and waits until its dataset is loaded.
export async function startWorker(setup: WorkerSetup): Promise<Worker> {
  const worker = new Worker(WORKER_URL, {
    workerData: setup,
    resourceLimits: { maxOldGenerationSizeMb: WORKER_HEAP_MB },
  });
  // Without an 'error' listener a worker crash between queries would crash the server.
  worker.on('error', (error: Error) => console.error('Sandbox worker error:', error.message));

  let message: WorkerMessage;
  try {
    message = await nextMessage(worker, SETUP_TIMEOUT_MS);
  } catch (error) {
    void worker.terminate();
    throw error;
  }
  if (message.type === 'setup-failed') {
    void worker.terminate();
    throw new AppError(500, 'SANDBOX_SETUP_FAILED', `Dataset setup failed: ${message.message}`);
  }
  return worker;
}

// Runs one query; on timeout or crash the worker is terminated.
export async function queryWorker(worker: Worker, sql: string, timeoutMs: number): Promise<QueryOutcome> {
  worker.postMessage({ sql } satisfies WorkerRequest);
  try {
    const message = await nextMessage(worker, timeoutMs);
    if (message.type !== 'result') {
      throw new Error(`Unexpected sandbox worker message: ${message.type}`);
    }
    return { result: message.result, workerAlive: true };
  } catch (error) {
    void worker.terminate();
    const timedOut = error instanceof Error && error.name === 'AbortError';
    const message = timedOut
      ? `canceling statement due to statement timeout (limit: ${timeoutMs} ms)`
      : 'The query stopped the database sandbox (out of memory).';
    return { result: { isError: true, error: message }, workerAlive: false };
  }
}
