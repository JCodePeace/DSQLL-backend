// Types shared by the sandbox service and worker. Types only: the worker loads it via type stripping.

// Values are JSON-safe (see toJsonSafe in the worker).
export type ExecutedQuery =
  | { isError: false; columns: string[]; rows: unknown[][]; rowCount: number; truncated: boolean }
  | { isError: true; error: string; position?: number };

// Passed to the worker as workerData.
export interface WorkerSetup {
  setupSql: string;
  maxRows: number;
  errorMessageMaxLength: number;
}

// Main thread to worker. A worker gets one query at a time, so no request id is needed.
export interface WorkerRequest {
  sql: string;
}

// Worker to main thread.
export type WorkerMessage =
  | { type: 'ready' }
  | { type: 'setup-failed'; message: string }
  | { type: 'result'; result: ExecutedQuery };
