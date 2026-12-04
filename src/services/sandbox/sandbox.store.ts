// Sandbox records: one per task, each with a lazily started worker. Idle ones are swept every minute.
import type { Worker } from 'node:worker_threads';
import { config } from '../../config/index.ts';
import { DatasetModel } from '../../models/dataset.model.ts';
import { AppError } from '../../utils/app-error.ts';
import { startWorker } from './sandbox.thread.ts';

const SWEEP_INTERVAL_MS = 60_000;

export interface Sandbox {
  setupSql: string;
  // Undefined until the first query and after the worker is stopped.
  worker: Promise<Worker> | undefined;
  // The previous query; the next one waits for it, so a worker runs one query at a time.
  queue: Promise<unknown>;
  lastUsedAt: number;
}

const taskSandboxes = new Map<number, Sandbox>();

export function newSandbox(setupSql: string): Sandbox {
  return { setupSql, worker: undefined, queue: Promise.resolve(), lastUsedAt: Date.now() };
}

// Returns the task's sandbox, creating it on first use. Throws 404 if the task does not exist.
export async function getTaskSandbox(taskId: number): Promise<Sandbox> {
  const existing = taskSandboxes.get(taskId);
  if (existing) {
    return existing;
  }
  const setupSql = await DatasetModel.findSetupSqlByTaskId(taskId);
  if (setupSql === null) {
    throw new AppError(404, 'TASK_NOT_FOUND', `Task ${taskId} does not exist`);
  }
  // Another request may have created it while this one waited for the database.
  const sandbox = taskSandboxes.get(taskId) ?? newSandbox(setupSql);
  taskSandboxes.set(taskId, sandbox);
  return sandbox;
}

// Starts the sandbox's worker in the background and returns it for callers that need to wait.
export function prepareWorker(sandbox: Sandbox): Promise<Worker> {
  const worker = startWorker({
    setupSql: sandbox.setupSql,
    maxRows: config.sandbox.maxRows,
    errorMessageMaxLength: config.sandbox.errorMessageMaxLength,
  });
  sandbox.worker = worker;
  // A failed start is forgotten, so the next query tries again.
  worker.catch(() => {
    if (sandbox.worker === worker) {
      sandbox.worker = undefined;
    }
  });
  return worker;
}

export function stopWorker(sandbox: Sandbox): void {
  void sandbox.worker?.then((worker) => worker.terminate()).catch(() => undefined);
  sandbox.worker = undefined;
}

// Drops sandboxes idle longer than SANDBOX_IDLE_TTL_MIN; the next query creates them again.
function sweepIdleSandboxes(): void {
  const cutoff = Date.now() - config.sandbox.idleTtlMs;
  for (const [taskId, sandbox] of taskSandboxes) {
    if (sandbox.lastUsedAt < cutoff) {
      stopWorker(sandbox);
      taskSandboxes.delete(taskId);
    }
  }
}

export function disposeAllSandboxes(): void {
  for (const sandbox of taskSandboxes.values()) {
    stopWorker(sandbox);
  }
  taskSandboxes.clear();
}

// unref: the sweeper alone should not keep a script running.
setInterval(sweepIdleSandboxes, SWEEP_INTERVAL_MS).unref();
