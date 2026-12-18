import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.model.js';
import { logger } from '../utils/logger.js';

const GOOGLE_OAUTH_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const FCM_SCOPE = 'https://www.googleapis.com/auth/firebase.messaging';

let cachedAccessToken = {
  token: null,
  expiresAt: 0,
};

export function clearFcmTokenCache() {
  cachedAccessToken = { token: null, expiresAt: 0 };
}

export function isFcmConfigured(config = env) {
  return Boolean(
    config.FIREBASE_PROJECT_ID && config.FIREBASE_CLIENT_EMAIL && config.FIREBASE_PRIVATE_KEY
  );
}

function stripQuotesAndComma(val) {
  return String(val || '')
    .trim()
    .replace(/^["']/, '')
    .replace(/["'],?\s*$/, '')
    .trim();
}

export function normalizePrivateKey(rawKey) {
  return stripQuotesAndComma(rawKey)
    .replace(/\\r\\n/g, '\n')
    .replace(/\\n/g, '\n')
    .trim();
}

export async function getFcmAccessToken({
  clientEmail = env.FIREBASE_CLIENT_EMAIL,
  privateKey = env.FIREBASE_PRIVATE_KEY,
  fetchFn = fetch,
} = {}) {
  const now = Date.now();
  if (cachedAccessToken.token && now < cachedAccessToken.expiresAt - 60000) {
    return cachedAccessToken.token;
  }

  const normalizedEmail = stripQuotesAndComma(clientEmail);
  const normalizedPem = normalizePrivateKey(privateKey);
  const signingKey = crypto.createPrivateKey({ key: normalizedPem, format: 'pem' });

  const nowSec = Math.floor(now / 1000);
  const assertion = jwt.sign(
    {
      iss: normalizedEmail,
      scope: FCM_SCOPE,
      aud: GOOGLE_OAUTH_TOKEN_URL,
      iat: nowSec,
      exp: nowSec + 3600,
    },
    signingKey,
    { algorithm: 'RS256' }
  );

  const response = await fetchFn(GOOGLE_OAUTH_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString(),
  });

  if (!response.ok) {
    throw new Error(`Google OAuth token exchange failed (${response.status})`);
  }

  const payload = await response.json();
  if (!payload?.access_token) {
    throw new Error('Missing access_token in Google OAuth response');
  }

  const expiresInMs = Number(payload.expires_in || 3600) * 1000;
  cachedAccessToken = {
    token: payload.access_token,
    expiresAt: now + expiresInMs,
  };
  return payload.access_token;
}

export async function sendFcmNotificationsForOrgs(
  { targetOrgIds = [], title, message, type, resourceType, resourceId },
  deps = {}
) {
  const projectId = stripQuotesAndComma(deps.projectId ?? env.FIREBASE_PROJECT_ID);
  const clientEmail = stripQuotesAndComma(deps.clientEmail ?? env.FIREBASE_CLIENT_EMAIL);
  const privateKey = deps.privateKey ?? env.FIREBASE_PRIVATE_KEY;

  if (!projectId || !clientEmail || !privateKey) {
    return { sent: 0, skipped: true, reason: 'FCM_NOT_CONFIGURED' };
  }

  const uniqueOrgs = [...new Set((targetOrgIds || []).filter(Boolean).map(String))];
  if (uniqueOrgs.length === 0) {
    return { sent: 0, skipped: true, reason: 'NO_TARGET_ORGS' };
  }

  const users = await User.find({
    organizationId: { $in: uniqueOrgs },
    isActive: true,
    'fcmTokens.0': { $exists: true },
  })
    .select('_id fcmTokens')
    .lean();

  const tokens = [
    ...new Set(
      users.flatMap((u) => (u.fcmTokens || []).map((entry) => entry?.token).filter(Boolean))
    ),
  ];

  if (tokens.length === 0) {
    return { sent: 0, skipped: true, reason: 'NO_DEVICE_TOKENS' };
  }

  const fetchFn = deps.fetchFn || fetch;
  const accessToken = deps.accessToken || (await getFcmAccessToken({ clientEmail, privateKey, fetchFn }));
  const endpoint = `https://fcm.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/messages:send`;

  let sent = 0;
  const invalidTokens = [];

  for (const token of tokens) {
    try {
      const resp = await fetchFn(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            token,
            notification: {
              title: String(title || 'UPTIMEGRID Alert'),
              body: String(message || ''),
            },
            data: {
              type: String(type || ''),
              resourceType: String(resourceType || ''),
              resourceId: String(resourceId || ''),
            },
            webpush: {
              fcmOptions: {
                link:
                  resourceType === 'EmergencyRequest' && resourceId
                    ? `/app/emergency/${resourceId}`
                    : '/app/notifications',
              },
            },
          },
        }),
      });

      if (resp.ok) {
        sent++;
      } else {
        const errBody = await resp.json().catch(() => ({}));
        const statusStr = JSON.stringify(errBody);
        if (/UNREGISTERED|INVALID_ARGUMENT|NOT_FOUND/i.test(statusStr)) {
          invalidTokens.push(token);
        }
      }
    } catch (err) {
      logger.warn('FCM dispatch request failed', { reason: err?.message });
    }
  }

  if (invalidTokens.length > 0) {
    await User.updateMany(
      { 'fcmTokens.token': { $in: invalidTokens } },
      { $pull: { fcmTokens: { token: { $in: invalidTokens } } } }
    ).catch(() => {});
  }

  return { sent, invalidRemoved: invalidTokens.length, skipped: false };
}
