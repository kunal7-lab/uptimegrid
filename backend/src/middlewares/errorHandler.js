import { env } from '../config/env.js';
import { ERROR_CODES } from '../constants/index.js';
import { AppError } from '../utils/AppError.js';
import { sendError } from '../utils/apiResponse.js';
import { logger } from '../utils/logger.js';

export function notFoundHandler(req, res) {
  return sendError(res, {
    statusCode: 404,
    code: ERROR_CODES.NOT_FOUND,
    message: `Route ${req.method} ${req.originalUrl} not found`,
    details: [],
  });
}

export function errorHandler(err, req, res, _next) {
  let statusCode = 500;
  let code = ERROR_CODES.INTERNAL_ERROR;
  let message = 'Internal server error';
  let details = [];

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
    details = err.details || [];
  } else if (err?.name === 'ZodError') {
    statusCode = 400;
    code = ERROR_CODES.VALIDATION_ERROR;
    message = 'Validation failed';
    details = (err.issues || []).map((issue) => ({
      field: issue.path?.join('.') || '',
      message: issue.message,
    }));
  } else if (err?.name === 'ValidationError') {
    statusCode = 400;
    code = ERROR_CODES.VALIDATION_ERROR;
    message = 'Database validation failed';
    details = Object.values(err.errors || {}).map((e) => ({
      field: e.path,
      message: e.message,
    }));
  } else if (err?.name === 'CastError') {
    statusCode = 400;
    code = ERROR_CODES.BAD_REQUEST;
    message = `Invalid identifier for ${err.path || 'field'}`;
    details = [{ field: err.path, message: 'Invalid format' }];
  } else if (err?.code === 11000) {
    statusCode = 409;
    code = ERROR_CODES.CONFLICT;
    const duplicateFields = Object.keys(err.keyPattern || {});
    message = duplicateFields.length
      ? `Duplicate value for ${duplicateFields.join(', ')}`
      : 'Resource already exists';
    details = duplicateFields.map((field) => ({
      field,
      message: 'Already exists',
    }));
  } else if (err?.code === 'P2002') {
    statusCode = 409;
    code = ERROR_CODES.CONFLICT;
    const targetFields = Array.isArray(err?.meta?.target) ? err.meta.target : [];
    message = targetFields.length
      ? `Duplicate value for ${targetFields.join(', ')}`
      : 'Resource already exists';
    details = targetFields.map((field) => ({
      field: String(field),
      message: 'Already exists',
    }));
  } else if (err?.code === 'P2025') {
    statusCode = 404;
    code = ERROR_CODES.NOT_FOUND;
    message = 'Requested resource was not found';
  } else if (err?.code === 'P2003') {
    statusCode = 400;
    code = ERROR_CODES.BAD_REQUEST;
    message = 'Referenced parent record does not exist';
  } else if (
    err?.name === 'PrismaClientInitializationError' ||
    ['P1001', 'P1002', 'P1008', 'P1017', 'P2024'].includes(err?.code) ||
    /Can't reach database server|Connection timed out|database is not connected/i.test(String(err?.message || ''))
  ) {
    statusCode = 503;
    code = ERROR_CODES.SERVICE_UNAVAILABLE;
    message = 'Database service is temporarily unavailable';
  } else if (err?.name === 'MulterError') {
    statusCode = err.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    code = ERROR_CODES.BAD_REQUEST;
    message = err.message || 'File upload error';
  } else if (err?.type === 'entity.parse.failed') {
    statusCode = 400;
    code = ERROR_CODES.BAD_REQUEST;
    message = 'Malformed JSON payload';
  } else if (err?.message === 'Not allowed by CORS') {
    statusCode = 403;
    code = ERROR_CODES.FORBIDDEN;
    message = 'Origin not allowed by CORS policy';
  } else if (err?.name === 'JsonWebTokenError' || err?.name === 'TokenExpiredError') {
    statusCode = 401;
    code = ERROR_CODES.UNAUTHORIZED;
    message = err.name === 'TokenExpiredError' ? 'Token has expired' : 'Invalid authentication token';
  }

  if (statusCode >= 500) {
    logger.error('Unhandled request error', {
      requestId: req.id,
      method: req.method,
      path: req.originalUrl,
      statusCode,
      error: err,
    });
  } else {
    logger.warn('Operational request error', {
      requestId: req.id,
      method: req.method,
      path: req.originalUrl,
      statusCode,
      code,
      message,
    });
  }

  if (!env.isProduction && statusCode >= 500 && err?.message && message === 'Internal server error') {
    message = err.message;
  }

  return sendError(res, {
    statusCode,
    code,
    message,
    details,
  });
}
