import type { Request, Response } from 'express';
import { z } from 'zod';
import { submit } from '../services/submission.service.ts';
import { parseRequest } from '../utils/parse-request.ts';

const submissionBody = z.object({
  taskId: z.number().int().positive(),
  studentId: z.string().trim().min(1).max(200),
  // Stored as submitted, so it is not trimmed.
  query: z
    .string()
    .max(10_000)
    .refine((query) => query.trim() !== '', 'Query is empty'),
});

export async function createSubmission(req: Request, res: Response): Promise<void> {
  const body = parseRequest(submissionBody, req.body);
  res.status(201).json(await submit(body));
}
