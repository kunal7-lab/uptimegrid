import { env } from '../config/env.js';
import { getDatabaseStatus } from '../config/database.js';
import { ERROR_CODES } from '../constants/index.js';
import { AppError } from '../utils/AppError.js';

/**
 * Rejects DB-dependent requests immediately with 503 SERVICE_UNAVAILABLE when
 * PostgreSQL is disconnected.
 * Test suites using mocked Prisma clients bypass this unless enforceDbReady is enabled.
 */
export function requireDatabaseReady(req, _res, next) {
  if (env.isTest && req.app?.get('enforceDbReady') !== true) {
    return next();
  }

  const db = getDatabaseStatus();
  if (!db.connected) {
    return next(
      new AppError(
        'Database service is temporarily unavailable',
        503,
        ERROR_CODES.SERVICE_UNAVAILABLE,
        [{ component: 'database', state: db.state }]
      )
    );
  }

  return next();
}
