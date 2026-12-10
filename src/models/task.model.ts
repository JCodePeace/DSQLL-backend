// Tasks and their reference queries. Reads never return the reference query, except getReferenceQuery.
import { prisma } from '../db/prisma.ts';
import type { Prisma } from '../generated/prisma/client.ts';

export interface TaskSummary {
  id: number;
  topicId: number;
  title: string;
  position: number;
}

// What a student may see; never contains the reference query.
export interface PublicTask {
  id: number;
  title: string;
  description: string;
  schemaDescription: string;
  requiresOrder: boolean;
}

export interface NewTask {
  topicId: number;
  datasetId: number;
  title: string;
  description: string;
  referenceQuery: string;
  requiresOrder: boolean;
}

const publicSelect = {
  id: true,
  title: true,
  description: true,
  requiresOrder: true,
  dataset: { select: { schemaDescription: true } },
} satisfies Prisma.TaskSelect;

function toPublicTask({ dataset, ...task }: Prisma.TaskGetPayload<{ select: typeof publicSelect }>): PublicTask {
  return { ...task, schemaDescription: dataset.schemaDescription };
}

export const TaskModel = {
  findAll(topicId?: number): Promise<TaskSummary[]> {
    return prisma.task.findMany({
      where: topicId === undefined ? {} : { topicId },
      select: { id: true, topicId: true, title: true, position: true },
      orderBy: [{ topicId: 'asc' }, { position: 'asc' }, { id: 'asc' }],
    });
  },

  async findPublicById(id: number): Promise<PublicTask | null> {
    const row = await prisma.task.findUnique({ where: { id }, select: publicSelect });
    return row ? toPublicTask(row) : null;
  },

  // Fields needed to grade a submission.
  findInternalById(id: number): Promise<{ id: number; requiresOrder: boolean } | null> {
    return prisma.task.findUnique({ where: { id }, select: { id: true, requiresOrder: true } });
  },

  // Only for the submission and feedback services; must never reach a response.
  async getReferenceQuery(taskId: number): Promise<string | null> {
    const reference = await prisma.taskReference.findUnique({ where: { taskId } });
    return reference?.referenceQuery ?? null;
  },

  // Creates the task and its reference in one statement. Throws P2002 if the title exists in the topic.
  async create({ referenceQuery, ...task }: NewTask): Promise<PublicTask> {
    const row = await prisma.task.create({
      data: { ...task, reference: { create: { referenceQuery } } },
      select: publicSelect,
    });
    return toPublicTask(row);
  },
};
