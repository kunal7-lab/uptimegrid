export function sanitizeObjectInPlace(target, depth = 0) {
  if (depth > 10 || target === null || typeof target !== 'object') {
    return target;
  }

  if (Array.isArray(target)) {
    for (let i = 0; i < target.length; i += 1) {
      sanitizeObjectInPlace(target[i], depth + 1);
    }
    return target;
  }

  for (const key of Object.keys(target)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
      delete target[key];
      continue;
    }
    if (key.startsWith('$') || key.includes('.')) {
      delete target[key];
      continue;
    }
    sanitizeObjectInPlace(target[key], depth + 1);
  }
  return target;
}

export function sanitizeMiddleware(req, _res, next) {
  if (req.body && typeof req.body === 'object') {
    sanitizeObjectInPlace(req.body);
  }
  if (req.params && typeof req.params === 'object') {
    sanitizeObjectInPlace(req.params);
  }
  if (req.query && typeof req.query === 'object') {
    const sanitizedQuery = sanitizeObjectInPlace({ ...req.query });
    req.sanitizedQuery = sanitizedQuery;
    try {
      Object.defineProperty(req, 'query', {
        value: sanitizedQuery,
        writable: true,
        configurable: true,
        enumerable: true,
      });
    } catch {
      // Fallback if query cannot be redefined on a custom request mock
    }
  }
  next();
}
