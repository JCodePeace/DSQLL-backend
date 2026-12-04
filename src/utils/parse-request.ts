import { z } from 'zod';
import { AppError } from './app-error.ts';

// Parses request data with a zod schema; throws 400 VALIDATION with the field errors.
export function parseRequest<T extends z.ZodType>(schema: T, data: unknown): z.output<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    throw new AppError(400, 'VALIDATION', 'Invalid request', z.flattenError(result.error));
  }
  return result.data;
}
