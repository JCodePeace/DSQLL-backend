// Submission: runs the student query and the reference query, compares them and saves the attempt.
import { prisma } from '../db/prisma.ts';
import type { SubmissionStatus } from '../generated/prisma/client.ts';
import { CompletionModel } from '../models/completion.model.ts';
import { SubmissionModel, type NewSubmission } from '../models/submission.model.ts';
import { TaskModel } from '../models/task.model.ts';
import { AppError } from '../utils/app-error.ts';
import { performComparison, type ComparisonResult } from './comparison.service.ts';
import { executeQuery, type ResultTable } from './sandbox/sandbox.service.ts';

export interface SubmissionInput {
  taskId: number;
  studentId: string;
  query: string;
}

export interface SubmissionResponse {
  submissionId: number;
  status: SubmissionStatus;
  error: string | null;
  errorPosition: number | null;
  result: { columns: string[]; rows: unknown[][]; truncated: boolean } | null;
  // Only on mismatch. The expected result may be shown; the reference query never is.
  expected: { columns: string[]; rows: unknown[][] } | null;
  diff: Omit<ComparisonResult, 'isMatched'> | null;
}

async function loadTask(taskId: number): Promise<{ requiresOrder: boolean; referenceQuery: string }> {
  const [task, referenceQuery] = await Promise.all([
    TaskModel.findInternalById(taskId),
    TaskModel.getReferenceQuery(taskId),
  ]);
  if (!task) {
    throw new AppError(404, 'TASK_NOT_FOUND', `Task ${taskId} does not exist`);
  }
  if (referenceQuery === null) {
    throw new AppError(500, 'TASK_MISCONFIGURED', `Task ${taskId} has no reference query`);
  }
  return { requiresOrder: task.requiresOrder, referenceQuery };
}

// A failing reference query is a task configuration error, so nothing is saved.
async function runReference(taskId: number, referenceQuery: string): Promise<ResultTable> {
  const reference = await executeQuery(taskId, referenceQuery);
  if (reference.isError) {
    console.error(`Reference query of task ${taskId} failed: ${reference.error}`);
    throw new AppError(500, 'TASK_MISCONFIGURED', `The reference query of task ${taskId} fails`);
  }
  return reference;
}

// A match also marks the task completed, in the same transaction.
async function save(submission: NewSubmission): Promise<number> {
  if (submission.status !== 'match') {
    const saved = await SubmissionModel.create(submission);
    return saved.id;
  }
  const [saved] = await prisma.$transaction([
    SubmissionModel.create(submission),
    CompletionModel.markCompleted(submission.taskId, submission.studentId),
  ]);
  return saved.id;
}

export async function submit({ taskId, studentId, query }: SubmissionInput): Promise<SubmissionResponse> {
  const task = await loadTask(taskId);
  const result = await executeQuery(taskId, query);
  const reference = await runReference(taskId, task.referenceQuery);

  if (result.isError) {
    const id = await save({ taskId, studentId, query, status: 'error', error: result.error, referenceResult: reference });
    return {
      submissionId: id,
      status: 'error',
      error: result.error,
      errorPosition: result.position ?? null,
      result: null,
      expected: null,
      diff: null,
    };
  }

  const { isMatched, ...diff } = performComparison(result, reference, task.requiresOrder);
  const status = isMatched ? 'match' : 'mismatch';
  const id = await save({ taskId, studentId, query, status, result, referenceResult: reference });
  return {
    submissionId: id,
    status,
    error: null,
    errorPosition: null,
    result: { columns: result.columns, rows: result.rows, truncated: result.truncated },
    expected: isMatched ? null : { columns: reference.columns, rows: reference.rows },
    diff: isMatched ? null : diff,
  };
}
