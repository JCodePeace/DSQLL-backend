import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from '../utils/app-error.ts';

export interface ErrorBody {
  error: { code: string; message: string; details?: unknown };
}

/** Errors thrown by express.json() carry a `type` and an HTTP `status`. */
function isBodyParserError(error: unknown): error is Error & { type: string; status: number } {
  return (
    error instanceof Error &&
    typeof (error as { type?: unknown }).type === 'string' &&
    typeof (error as { status?: unknown }).status === 'number'
  );
}

export const notFoundHandler: RequestHandler = (req, _res, next) => {
  next(new AppError(404, 'NOT_FOUND', `Route ${req.method} ${req.path} does not exist`));
};

export const errorHandler: ErrorRequestHandler = (error: unknown, _req, res, _next) => {
  let status = 500;
  let body: ErrorBody = { error: { code: 'INTERNAL', message: 'Internal server error' } };

  if (error instanceof AppError) {
    status = error.status;
    body = { error: { code: error.code, message: error.message } };
    if (error.details !== undefined) {
      body.error.details = error.details;
    }
  } else if (isBodyParserError(error) && error.type === 'entity.parse.failed') {
    status = 400;
    body = { error: { code: 'INVALID_JSON', message: 'Request body is not valid JSON' } };
  } else if (isBodyParserError(error) && error.type === 'entity.too.large') {
    status = 413;
    body = { error: { code: 'BODY_TOO_LARGE', message: 'Request body is too large' } };
  }

  if (status >= 500) {
    // Log the full error; never send the stack to the client.
    console.error(error);
  }

  res.status(status).json(body);
};
