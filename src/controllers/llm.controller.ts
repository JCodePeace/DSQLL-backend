import type { Request, Response } from 'express';
import { z } from 'zod';
import { llm } from '../services/llm/llm.service.ts';
import { parseRequest } from '../utils/parse-request.ts';

const textBody = z.object({
  system: z.string().min(1).max(20_000),
  input: z.string().min(1).max(40_000),
});

// Raw passthrough to the model. Mounted only when ENABLE_LLM_TEXT_ENDPOINT=true.
export async function generateText(req: Request, res: Response): Promise<void> {
  const body = parseRequest(textBody, req.body);
  res.json(await llm.generate(body));
}
