import type { Request, Response } from 'express';
import { z } from 'zod';
import { generateFeedbackOrHint } from '../services/feedback-hint.service.ts';
import { parseRequest } from '../utils/parse-request.ts';

// Nothing else comes from the client: the query and results are read from the last submission.
const feedbackHintBody = z.object({
  type: z.enum(['feedback', 'hint']),
  taskId: z.number().int().positive(),
  studentId: z.string().trim().min(1).max(200),
});

export async function createFeedbackOrHint(req: Request, res: Response): Promise<void> {
  const body = parseRequest(feedbackHintBody, req.body);
  res.json(await generateFeedbackOrHint(body));
}
