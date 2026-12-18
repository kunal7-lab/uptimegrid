import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { ERROR_CODES } from '../constants/index.js';
import { AppError } from '../utils/AppError.js';

const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];
const DEFAULT_JWKS_TTL_MS = 5 * 60 * 1000;

let jwksCache = {
  keys: [],
  expiresAt: 0,
};

export function clearGoogleJwksCache() {
  jwksCache = { keys: [], expiresAt: 0 };
}

function parseMaxAgeMs(cacheControlHeader) {
  const match = String(cacheControlHeader || '').match(/max-age=(\d+)/i);
  if (!match) return DEFAULT_JWKS_TTL_MS;
  const seconds = Number(match[1]);
  if (!Number.isFinite(seconds) || seconds <= 0) return DEFAULT_JWKS_TTL_MS;
  return Math.min(seconds * 1000, 60 * 60 * 1000);
}

async function fetchGoogleJwks({ forceRefresh = false, fetchFn = fetch, timeoutMs = 8000 } = {}) {
  const now = Date.now();
  if (!forceRefresh && jwksCache.keys.length > 0 && now < jwksCache.expiresAt) {
    return jwksCache.keys;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchFn(GOOGLE_JWKS_URL, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new AppError(
        'Failed to fetch Google signing keys for ID-token verification',
        503,
        ERROR_CODES.SERVICE_UNAVAILABLE
      );
    }

    const body = await response.json();
    if (!Array.isArray(body?.keys) || body.keys.length === 0) {
      throw new AppError(
        'Invalid Google JWKS response',
        503,
        ERROR_CODES.SERVICE_UNAVAILABLE
      );
    }

    const ttlMs = parseMaxAgeMs(response.headers?.get?.('cache-control'));
    jwksCache = {
      keys: body.keys,
      expiresAt: now + ttlMs,
    };
    return body.keys;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      'Unable to reach Google Identity Services for token verification',
      503,
      ERROR_CODES.SERVICE_UNAVAILABLE
    );
  } finally {
    clearTimeout(timer);
  }
}

async function resolveSigningKey(kid, deps = {}) {
  const loadKeys = deps.fetchJwks || fetchGoogleJwks;
  let keys = await loadKeys({ forceRefresh: false, fetchFn: deps.fetchFn });
  let jwk = keys.find((item) => item?.kid === kid && item?.kty === 'RSA');

  if (!jwk) {
    keys = await loadKeys({ forceRefresh: true, fetchFn: deps.fetchFn });
    jwk = keys.find((item) => item?.kid === kid && item?.kty === 'RSA');
  }

  if (!jwk) {
    throw new AppError('Google ID token signing key could not be verified', 401, ERROR_CODES.UNAUTHORIZED);
  }

  return crypto.createPublicKey({ key: jwk, format: 'jwk' });
}

export async function verifyGoogleIdToken(idToken, deps = {}) {
  const clientId = deps.clientId ?? env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new AppError(
      'Google Sign-In is not configured on the server (missing GOOGLE_CLIENT_ID)',
      503,
      ERROR_CODES.SERVICE_UNAVAILABLE
    );
  }

  if (!idToken || typeof idToken !== 'string') {
    throw new AppError('Google ID token credential is required', 400, ERROR_CODES.BAD_REQUEST);
  }

  const decoded = jwt.decode(idToken, { complete: true });
  if (!decoded?.header || decoded.header.alg !== 'RS256' || !decoded.header.kid) {
    throw new AppError('Invalid Google ID token format or algorithm', 401, ERROR_CODES.UNAUTHORIZED);
  }

  const publicKey = await resolveSigningKey(decoded.header.kid, deps);

  let payload;
  try {
    payload = jwt.verify(idToken, publicKey, {
      algorithms: ['RS256'],
      issuer: GOOGLE_ISSUERS,
      audience: clientId,
      clockTolerance: 30,
    });
  } catch (err) {
    const message =
      err?.name === 'TokenExpiredError'
        ? 'Google ID token has expired'
        : 'Invalid Google ID token signature or claims';
    throw new AppError(message, 401, ERROR_CODES.UNAUTHORIZED);
  }

  if (!payload?.sub || !payload?.email) {
    throw new AppError('Google ID token is missing required identity claims', 401, ERROR_CODES.UNAUTHORIZED);
  }

  if (payload.email_verified !== true) {
    throw new AppError('Google email address must be verified', 401, ERROR_CODES.UNAUTHORIZED);
  }

  const normalizedEmail = String(payload.email).toLowerCase().trim();
  const rawName = String(payload.name || '').trim();
  const fallbackName = normalizedEmail.split('@')[0] || 'UPTIMEGRID Operator';
  const name = rawName.length >= 2 ? rawName.slice(0, 100) : fallbackName.padEnd(2, '_').slice(0, 100);

  return {
    googleId: String(payload.sub),
    email: normalizedEmail,
    name,
    emailVerified: true,
    picture: payload.picture ? String(payload.picture) : null,
  };
}
