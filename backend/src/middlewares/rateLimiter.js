import { rateLimit } from 'express-rate-limit';
import { env } from '../config/env.js';
import { ERROR_CODES } from '../constants/index.js';

function createRateLimitHandler(message) {
  return (_req, res) => {
    res.status(429).json({
      success: false,
      error: {
        code: ERROR_CODES.RATE_LIMITED,
        message,
        details: [],
      },
    });
  };
}

export const apiRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.isTest ? 10000 : env.RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler('Too many requests. Please try again later.'),
});

export const authRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.isTest ? 1000 : env.AUTH_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: false,
  handler: createRateLimitHandler('Too many authentication attempts. Please try again later.'),
});

export const aiRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.isTest ? 1000 : env.AI_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler(
    'AI extraction rate limit exceeded. Please refine structured filters or retry shortly.'
  ),
});

export const aiSearchRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.isTest ? 1000 : env.AI_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => !String(req.body?.text || '').trim(),
  handler: createRateLimitHandler(
    'AI search rate limit exceeded. Clear the natural-language prompt and search via structured filters.'
  ),
});

export const uploadRateLimiter = rateLimit({
  windowMs: env.RATE_LIMIT_WINDOW_MS,
  max: env.isTest ? 1000 : env.UPLOAD_RATE_LIMIT_MAX,
  standardHeaders: true,
  legacyHeaders: false,
  handler: createRateLimitHandler(
    'Image upload rate limit exceeded. Please wait before uploading or deleting additional media.'
  ),
});
