import { Router } from 'express';
import { getHealth } from '../controllers/health.controller.ts';

export function createRouter(): Router {
  const router = Router();

  router.get('/health', getHealth);

  return router;
}
