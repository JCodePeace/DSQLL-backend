import express from 'express';
import { config } from './config/index.ts';
import { errorHandler, notFoundHandler } from './middleware/error-handler.ts';
import { createRouter } from './routes/index.ts';
import { llm } from './services/llm/llm.service.ts';

try {
  await llm.init();
} catch (error) {
  console.error('LLM startup check failed:', error instanceof Error ? error.message : error);
  process.exit(1);
}

const app = express();

app.disable('x-powered-by');
app.use(express.json({ limit: '64kb' }));

app.use(createRouter());

app.use(notFoundHandler);
app.use(errorHandler);

app.listen(config.port, (error?: Error) => {
  if (error) {
    console.error(`Could not start the server on port ${config.port}:`, error.message);
    process.exit(1);
  }
  console.log(`Server listening on http://localhost:${config.port} (${config.nodeEnv})`);
});
