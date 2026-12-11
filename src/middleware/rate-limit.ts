import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import { config } from '../config/index.ts';
import { AppError } from '../utils/app-error.ts';

// In-memory limit per student (per IP when the body has no studentId) for LLM requests.
export const feedbackHintRateLimit = rateLimit({
  windowMs: 60_000,
  limit: config.feedbackHint.rateLimitPerMin,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  keyGenerator: (req) => {
    const studentId: unknown = req.body?.studentId;
    return typeof studentId === 'string' ? `student:${studentId.trim()}` : `ip:${ipKeyGenerator(req.ip ?? '')}`;
  },
  handler: (_req, _res, next) => {
    next(new AppError(429, 'RATE_LIMITED', 'Too many requests, please wait a minute'));
  },
});
