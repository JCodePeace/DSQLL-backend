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

export const SubmissionModel = {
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
