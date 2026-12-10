// Types shared by the sandbox service and worker. Types only: the worker loads it via type stripping.

// A query result. Values are JSON-safe (see toJsonSafe in the worker).
export interface ResultTable {
  columns: string[];
  rows: unknown[][];
  rowCount: number;
  truncated: boolean;
}

export type ExecutedQuery = ({ isError: false } & ResultTable) | { isError: true; error: string; position?: number };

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
