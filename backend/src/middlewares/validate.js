import { AppError } from '../utils/AppError.js';
import { ERROR_CODES } from '../constants/index.js';

export function validate(schemas = {}) {
  return (req, _res, next) => {
    const details = [];

    if (schemas.params) {
      const parsed = schemas.params.safeParse(req.params);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          details.push({
            location: 'params',
            field: issue.path.join('.'),
            message: issue.message,
          });
        }
      } else {
        req.params = parsed.data;
      }
    }

    if (schemas.query) {
      const parsed = schemas.query.safeParse(req.query);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          details.push({
            location: 'query',
            field: issue.path.join('.'),
            message: issue.message,
          });
        }
      } else {
        req.validatedQuery = parsed.data;
      }
    }

    if (schemas.body) {
      const parsed = schemas.body.safeParse(req.body);
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          details.push({
            location: 'body',
            field: issue.path.join('.'),
            message: issue.message,
          });
        }
      } else {
        req.body = parsed.data;
      }
    }

    if (details.length > 0) {
      return next(
        new AppError('Validation failed', 400, ERROR_CODES.VALIDATION_ERROR, details)
      );
    }

    return next();
  };
}
