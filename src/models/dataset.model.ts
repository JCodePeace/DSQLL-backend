import { prisma } from '../db/prisma.ts';

export const DatasetModel = {
  /** The setup SQL of the dataset a task uses, or null if the task does not exist. */
  async findSetupSqlByTaskId(taskId: number): Promise<string | null> {
    const task = await prisma.task.findUnique({
      where: { id: taskId },
      select: { dataset: { select: { setupSql: true } } },
    });
    return task?.dataset.setupSql ?? null;
  },
};
