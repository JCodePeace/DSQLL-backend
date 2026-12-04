// Content: topics and tasks. A new task is saved only if its reference query runs on the dataset.
import { config } from '../config/index.ts';
import { Prisma } from '../generated/prisma/client.ts';
import { DatasetModel } from '../models/dataset.model.ts';
import { TaskModel, type NewTask, type PublicTask, type TaskSummary } from '../models/task.model.ts';
import { TopicModel, type TopicView } from '../models/topic.model.ts';
import { AppError } from '../utils/app-error.ts';
import { executeOnDataset } from './sandbox/sandbox.service.ts';

export interface CreatedTask {
  task: PublicTask;
  // Shown to the teacher to confirm the expected result; the query itself is not echoed.
  referenceResult: { columns: string[]; rows: unknown[][]; rowCount: number };
}

export function listTopics(): Promise<TopicView[]> {
  return TopicModel.findAll();
}

export function listTasks(topicId?: number): Promise<TaskSummary[]> {
  return TaskModel.findAll(topicId);
}

export async function getTask(id: number): Promise<PublicTask> {
  const task = await TaskModel.findPublicById(id);
  if (!task) {
    throw new AppError(404, 'TASK_NOT_FOUND', `Task ${id} does not exist`);
  }
  return task;
}

export async function createTask(input: NewTask): Promise<CreatedTask> {
  if (!(await TopicModel.exists(input.topicId))) {
    throw new AppError(400, 'TOPIC_NOT_FOUND', `Topic ${input.topicId} does not exist`);
  }
  const setupSql = await DatasetModel.findSetupSqlById(input.datasetId);
  if (setupSql === null) {
    throw new AppError(400, 'DATASET_NOT_FOUND', `Dataset ${input.datasetId} does not exist`);
  }

  const result = await executeOnDataset(setupSql, input.referenceQuery);
  if (result.isError) {
    const { error, position } = result;
    throw new AppError(400, 'INVALID_REFERENCE_QUERY', 'The reference query fails on the dataset', {
      error,
      position,
    });
  }
  // A statement without columns (SET, COMMIT, ...) cannot be compared with a student result.
  if (result.columns.length === 0) {
    throw new AppError(400, 'INVALID_REFERENCE_QUERY', 'The reference query returns no columns');
  }
  if (result.truncated) {
    throw new AppError(
      400,
      'INVALID_REFERENCE_QUERY',
      `The reference query returns more than ${config.sandbox.maxRows} rows`,
    );
  }

  try {
    const task = await TaskModel.create(input);
    return { task, referenceResult: { columns: result.columns, rows: result.rows, rowCount: result.rowCount } };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new AppError(409, 'TASK_EXISTS', `Topic ${input.topicId} already has a task "${input.title}"`);
    }
    throw error;
  }
}
