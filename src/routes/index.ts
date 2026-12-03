import { Router } from 'express';
import { getHealth } from '../controllers/health.controller.ts';

/** One router per controller is mounted here as the modules are added. */
export function createRouter(): Router {
  const router = Router();

  router.get('/health', getHealth);

  return router;
}
