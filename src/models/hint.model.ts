import { prisma } from '../db/prisma.ts';

export interface NewHint {
  taskId: number;
  studentId: string;
  // Null when the hint was asked before any submission.
  submissionId: number | null;
  level: number;
  content: string;
  blocked: boolean;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export interface ShownHint {
  level: number;
  content: string;
}

export const HintModel = {
  create(hint: NewHint) {
    return prisma.hint.create({ data: hint, select: { id: true } });
  },

  // Hints the student has seen, oldest first. Blocked hints are not part of the sequence.
  findShown(taskId: number, studentId: string): Promise<ShownHint[]> {
    return prisma.hint.findMany({
      where: { taskId, studentId, blocked: false },
      select: { level: true, content: true },
      orderBy: { createdAt: 'asc' },
    });
  },
};
