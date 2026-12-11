import { prisma } from '../db/prisma.ts';

export interface NewFeedback {
  taskId: number;
  studentId: string;
  submissionId: number;
  content: string;
  blocked: boolean;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
}

export const FeedbackModel = {
  create(feedback: NewFeedback) {
    return prisma.feedback.create({ data: feedback, select: { id: true } });
  },
};
