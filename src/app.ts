import express, { type Express } from 'express';
import { errorHandler, notFoundHandler } from './middleware/error-handler.ts';
import { createRouter } from './routes/index.ts';

export const JSON_BODY_LIMIT = '64kb';

/** Builds the Express app without starting it, so tests can run it on a random port. */
export function createApp(): Express {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: JSON_BODY_LIMIT }));

  app.use(createRouter());

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
