import path from 'node:path';
import dotenv from 'dotenv';
import { z } from 'zod';

if (process.env.NODE_ENV !== 'test') {
  dotenv.config({
    path: path.resolve(import.meta.dirname, '../../.env'),
    quiet: true,
  });
}

const booleanString = z
  .union([z.boolean(), z.string()])
  .transform((val) => {
    if (typeof val === 'boolean') return val;
    return val.toLowerCase() === 'true';
  });

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    API_VERSION: z.string().trim().min(1).default('v1'),
    LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug']).default('info'),
    DATABASE_URL: z.string().trim().optional().default(''),
    DIRECT_URL: z.string().trim().optional().default(''),
    JWT_SECRET: z.string().optional().default(''),
    JWT_REFRESH_SECRET: z.string().optional().default(''),
    JWT_ACCESS_EXPIRES_IN: z.string().trim().min(1).default('15m'),
    JWT_REFRESH_EXPIRES_IN: z.string().trim().min(1).default('7d'),
    COOKIE_SECURE: booleanString.optional().default(false),
    COOKIE_SAME_SITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    CLIENT_URL: z.string().trim().default('http://localhost:5173'),
    RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(900000),
    RATE_LIMIT_MAX: z.coerce.number().int().positive().default(300),
    AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
    AI_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(30),
    UPLOAD_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
    CLOUDINARY_URL: z.string().trim().optional().default(''),
    GEMINI_API_KEY: z.string().trim().optional().default(''),
    GEMINI_MODEL: z.string().trim().default('gemini-3.5-flash-lite'),
    GEMINI_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(8000),
    GOOGLE_CLIENT_ID: z.string().trim().optional().default(''),
    FIREBASE_PROJECT_ID: z.string().trim().optional().default(''),
    FIREBASE_CLIENT_EMAIL: z.string().trim().optional().default(''),
    FIREBASE_PRIVATE_KEY: z.string().trim().optional().default(''),
  })
  .superRefine((data, ctx) => {
    if (data.DATABASE_URL && !/^postgres(?:ql)?:\/\//i.test(data.DATABASE_URL)) {
      ctx.addIssue({
        code: 'custom',
        path: ['DATABASE_URL'],
        message: 'DATABASE_URL must be a valid postgres:// or postgresql:// connection string',
      });
    }
    if (data.NODE_ENV === 'production') {
      if (!data.DATABASE_URL) {
        ctx.addIssue({
          code: 'custom',
          path: ['DATABASE_URL'],
          message: 'DATABASE_URL is required in production',
        });
      }
      if (!data.JWT_SECRET || data.JWT_SECRET.length < 32) {
        ctx.addIssue({
          code: 'custom',
          path: ['JWT_SECRET'],
          message: 'JWT_SECRET must be at least 32 characters in production',
        });
      }
      if (!data.JWT_REFRESH_SECRET || data.JWT_REFRESH_SECRET.length < 32) {
        ctx.addIssue({
          code: 'custom',
          path: ['JWT_REFRESH_SECRET'],
          message: 'JWT_REFRESH_SECRET must be at least 32 characters in production',
        });
      }
    }
  });

export function validateEnv(rawEnv = process.env) {
  const parsed = envSchema.safeParse(rawEnv);
  if (!parsed.success) {
    const details = parsed.error.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
    const err = new Error(`Environment validation failed: ${details.map((d) => `${d.field}: ${d.message}`).join('; ')}`);
    err.details = details;
    throw err;
  }

  const data = parsed.data;
  const fallbackSecret = data.NODE_ENV === 'test' ? 'test-access-secret-key-minimum-32-chars' : 'dev-only-access-secret-do-not-use-in-prod';
  const fallbackRefresh = data.NODE_ENV === 'test' ? 'test-refresh-secret-key-minimum-32-chars' : 'dev-only-refresh-secret-do-not-use-in-prod';

  const allowedOrigins = data.CLIENT_URL.split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  return Object.freeze({
    ...data,
    JWT_SECRET: data.JWT_SECRET || fallbackSecret,
    JWT_REFRESH_SECRET: data.JWT_REFRESH_SECRET || fallbackRefresh,
    isProduction: data.NODE_ENV === 'production',
    isTest: data.NODE_ENV === 'test',
    allowedOrigins,
  });
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function isOriginAllowed(origin, allowedOrigins = env.allowedOrigins) {
  if (!origin) return true;
  const normalizedOrigin = String(origin).trim().replace(/\/+$/, '');
  for (const allowed of allowedOrigins) {
    if (allowed === '*') return true;
    if (allowed === normalizedOrigin) return true;
    if (allowed.includes('*')) {
      const pattern = new RegExp(`^${allowed.split('*').map(escapeRegex).join('[^/]+')}$`, 'i');
      if (pattern.test(normalizedOrigin)) return true;
    }
  }
  return false;
}

export const env = validateEnv(process.env);
