import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { AppError } from './AppError.js';
import { ERROR_CODES } from '../constants/index.js';

export function signAccessToken({ userId, role, organizationId = null }) {
  return jwt.sign(
    {
      sub: String(userId),
      role,
      organizationId: organizationId ? String(organizationId) : null,
      purpose: 'access',
      jti: crypto.randomUUID(),
    },
    env.JWT_SECRET,
    { expiresIn: env.JWT_ACCESS_EXPIRES_IN }
  );
}

export function signRefreshToken({ userId, familyId }) {
  return jwt.sign(
    {
      sub: String(userId),
      familyId,
      purpose: 'refresh',
      jti: crypto.randomUUID(),
    },
    env.JWT_REFRESH_SECRET,
    { expiresIn: env.JWT_REFRESH_EXPIRES_IN }
  );
}

export function verifyAccessToken(token) {
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET);
  } catch (err) {
    const message = err.name === 'TokenExpiredError' ? 'Access token has expired' : 'Invalid access token';
    throw new AppError(message, 401, ERROR_CODES.UNAUTHORIZED);
  }

  if (payload?.purpose !== 'access' || !payload?.sub) {
    throw new AppError('Invalid token purpose', 401, ERROR_CODES.UNAUTHORIZED);
  }
  return payload;
}

export function verifyRefreshToken(token) {
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_REFRESH_SECRET);
  } catch (err) {
    const message = err.name === 'TokenExpiredError' ? 'Refresh token has expired' : 'Invalid refresh token';
    throw new AppError(message, 401, ERROR_CODES.UNAUTHORIZED);
  }

  if (payload?.purpose !== 'refresh' || !payload?.sub || !payload?.familyId) {
    throw new AppError('Invalid refresh token purpose', 401, ERROR_CODES.UNAUTHORIZED);
  }
  return payload;
}

export function hashToken(rawToken) {
  return crypto.createHash('sha256').update(String(rawToken)).digest('hex');
}

export function parseDurationMs(expr, defaultMs = 7 * 24 * 60 * 60 * 1000) {
  if (typeof expr === 'number' && Number.isFinite(expr)) return expr * 1000;
  const match = String(expr || '').trim().match(/^(\d+)([smhd])$/i);
  if (!match) return defaultMs;
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return value * (multipliers[unit] || 1000);
}
