import { prisma } from '../db/prisma.ts';

export const CompletionModel = {
  // Keeps the first completion time when a solved task is solved again. Not awaited, for $transaction.
  markCompleted(taskId: number, studentId: string) {
    return prisma.taskCompletion.upsert({
      where: { taskId_studentId: { taskId, studentId } },
      create: { taskId, studentId },
      update: {},
    });
  },
};
