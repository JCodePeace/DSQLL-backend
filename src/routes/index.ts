import { Router } from 'express';
import * as content from '../controllers/content.controller.ts';
import { getHealth } from '../controllers/health.controller.ts';
import { createSubmission } from '../controllers/submission.controller.ts';

export function createRouter(): Router {
  const router = Router();

  router.get('/health', getHealth);

  router.get('/topics', content.listTopics);
  router.get('/tasks', content.listTasks);
  router.get('/tasks/:id', content.getTask);
  router.post('/tasks', content.createTask);

  router.post('/submission', createSubmission);

  return router;
}
