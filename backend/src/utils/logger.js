import { env } from '../config/env.js';

const LEVEL_PRIORITY = {
  error: 0,
  warn: 1,
  info: 2,
  debug: 3,
};

const SENSITIVE_KEYS = new Set([
  'password',
  'passwordhash',
  'currentpassword',
  'newpassword',
  'refreshtoken',
  'tokenhash',
  'accesstoken',
  'token',
  'authorization',
  'cookie',
  'set-cookie',
  'secret',
  'jwt_secret',
  'jwt_refresh_secret',
  'apikey',
  'gemini_api_key',
  'x-api-key',
  'mongodb_uri',
  'database_url',
  'direct_url',
  'firebase_private_key',
  'private_key',
  'fcmtoken',
  'cloudinary_url',
]);

function maskConnectionStrings(str) {
  return str
    .replace(/(mongodb(?:\+srv)?:\/\/)([^:\s/@]+):([^@\s]+)@/gi, '$1***:***@')
    .replace(/(postgres(?:ql)?:\/\/)([^:\s/@]+):([^@\s]+)@/gi, '$1***:***@')
    .replace(/(cloudinary:\/\/)([^:\s/@]+):([^@\s]+)@/gi, '$1***:***@');
}

export function redactSensitive(value, depth = 0) {
  if (depth > 6 || value === null || value === undefined) {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, depth + 1));
  }
  if (typeof value === 'string') {
    return maskConnectionStrings(value);
  }
  if (value instanceof Error) {
    return {
      name: value.name,
      message: maskConnectionStrings(value.message || ''),
      code: value.code,
      ...(env.isProduction ? {} : { stack: value.stack ? maskConnectionStrings(value.stack) : undefined }),
    };
  }
  if (typeof value === 'object') {
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      if (SENSITIVE_KEYS.has(key.toLowerCase())) {
        out[key] = '[REDACTED]';
      } else {
        out[key] = redactSensitive(val, depth + 1);
      }
    }
    return out;
  }
  return value;
}

function shouldLog(level) {
  if (env.isTest && level !== 'error') {
    return false;
  }
  return (LEVEL_PRIORITY[level] ?? 2) <= (LEVEL_PRIORITY[env.LOG_LEVEL] ?? 2);
}

function writeLog(level, message, meta = {}) {
  if (!shouldLog(level)) return;

  const entry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    ...redactSensitive(meta),
  };

  const serialized = JSON.stringify(entry);
  if (level === 'error') {
    console.error(serialized);
  } else if (level === 'warn') {
    console.warn(serialized);
  } else {
    console.log(serialized);
  }
}

export const logger = {
  error: (message, meta) => writeLog('error', message, meta),
  warn: (message, meta) => writeLog('warn', message, meta),
  info: (message, meta) => writeLog('info', message, meta),
  debug: (message, meta) => writeLog('debug', message, meta),
};
