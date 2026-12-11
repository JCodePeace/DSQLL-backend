import { Router } from 'express';
import { config } from '../config/index.ts';
import * as content from '../controllers/content.controller.ts';
import { createFeedbackOrHint } from '../controllers/feedback-hint.controller.ts';
import { getHealth } from '../controllers/health.controller.ts';
import { generateText } from '../controllers/llm.controller.ts';
import { createSubmission } from '../controllers/submission.controller.ts';
import { feedbackHintRateLimit } from '../middleware/rate-limit.ts';

export function createRouter(): Router {
  const router = Router();

  router.get('/health', getHealth);

  router.get('/topics', content.listTopics);
  router.get('/tasks', content.listTasks);
  router.get('/tasks/:id', content.getTask);
  router.post('/tasks', content.createTask);

  router.post('/submission', createSubmission);
  router.post('/feedback-and-hint', feedbackHintRateLimit, createFeedbackOrHint);

  if (config.enableLlmTextEndpoint) {
    router.post('/llm/text', generateText);
  }

  return router;
}
