import { prisma } from '../db/prisma.ts';
import type { Prisma, SubmissionStatus } from '../generated/prisma/client.ts';
import type { ResultTable } from '../services/sandbox/sandbox.types.ts';

export interface NewSubmission {
  taskId: number;
  studentId: string;
  query: string;
  status: SubmissionStatus;
  error?: string;
  result?: ResultTable;
  referenceResult: ResultTable;
}

// Sandbox values are JSON-safe, so a result table can be stored as is.
function toJson(table: ResultTable): Prisma.InputJsonObject {
  const { columns, rows, rowCount, truncated } = table;
  return { columns, rows: rows as Prisma.InputJsonArray, rowCount, truncated };
}

export interface LastSubmission {
  id: number;
  query: string;
  status: SubmissionStatus;
  error: string | null;
  result: ResultTable | null;
  referenceResult: ResultTable;
}

export const SubmissionModel = {
  async findLast(taskId: number, studentId: string): Promise<LastSubmission | null> {
    const row = await prisma.submission.findFirst({
      where: { taskId, studentId },
      select: { id: true, query: true, status: true, error: true, result: true, referenceResult: true },
      orderBy: { createdAt: 'desc' },
    });
    if (!row) {
      return null;
    }
    // Stored by create() below, so the JSON has the ResultTable shape.
    return {
      ...row,
      result: row.result as ResultTable | null,
      referenceResult: row.referenceResult as unknown as ResultTable,
    };
  },

  // Not awaited here, so it can run inside prisma.$transaction([...]).
  create({ result, referenceResult, ...submission }: NewSubmission) {
    return prisma.submission.create({
      data: {
        ...submission,
        result: result ? toJson(result) : undefined,
        referenceResult: toJson(referenceResult),
      },
      select: { id: true },
    });
  },
};
