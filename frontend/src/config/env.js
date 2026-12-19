const PRODUCTION_API_BASE_URL = 'https://uptimegrid-backend.onrender.com/api';
const PRODUCTION_SOCKET_URL = 'https://uptimegrid-backend.onrender.com';

const DEFAULT_API_BASE_URL = import.meta.env.PROD
  ? PRODUCTION_API_BASE_URL
  : 'http://localhost:5000/api';

const DEFAULT_SOCKET_URL = import.meta.env.PROD
  ? PRODUCTION_SOCKET_URL
  : 'http://localhost:5000';

export function isLocalhostUrl(url = '') {
  return /^https?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?(?:\/|$)/i.test(
    String(url || '').trim()
  );
}

export function isLocalHostname(hostname = '') {
  const host = String(hostname || '').trim().toLowerCase();
  return !host || host === 'localhost' || host === '127.0.0.1' || host === '::1';
}

export function normalizeApiBaseUrl(rawUrl, fallback = DEFAULT_API_BASE_URL) {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
  const base = (trimmed || String(fallback || '').trim()).replace(/\/+$/, '');
  const withoutDuplicateApi = base.replace(/(?:\/api)+$/i, '');
  return `${withoutDuplicateApi}/api`;
}

export function normalizeSocketUrl(rawUrl, fallback = DEFAULT_SOCKET_URL) {
  const trimmed = String(rawUrl || '').trim().replace(/\/+$/, '');
  const base = (trimmed || String(fallback || '').trim()).replace(/\/+$/, '');
  return base.replace(/(?:\/api)+$/i, '');
}

export function resolveApiBaseUrl({
  rawUrl = import.meta.env.VITE_API_BASE_URL,
  isProd = import.meta.env.PROD,
  hostname = typeof window !== 'undefined' ? window.location.hostname : '',
  devFallback = DEFAULT_API_BASE_URL,
} = {}) {
  const trimmed = String(rawUrl || '').trim();
  const forceProd = Boolean(isProd) || !isLocalHostname(hostname);

  if (forceProd && (!trimmed || isLocalhostUrl(trimmed))) {
    return PRODUCTION_API_BASE_URL;
  }

  return normalizeApiBaseUrl(trimmed, forceProd ? PRODUCTION_API_BASE_URL : devFallback);
}

export function resolveSocketUrl({
  rawUrl = import.meta.env.VITE_SOCKET_URL,
  apiBaseUrl,
  isProd = import.meta.env.PROD,
  hostname = typeof window !== 'undefined' ? window.location.hostname : '',
  devFallback = DEFAULT_SOCKET_URL,
} = {}) {
  const trimmed = String(rawUrl || '').trim();
  const forceProd = Boolean(isProd) || !isLocalHostname(hostname);

  if (forceProd) {
    if (trimmed && !isLocalhostUrl(trimmed)) {
      return normalizeSocketUrl(trimmed, PRODUCTION_SOCKET_URL);
    }
    if (apiBaseUrl && !isLocalhostUrl(apiBaseUrl)) {
      return normalizeSocketUrl(apiBaseUrl, PRODUCTION_SOCKET_URL);
    }
    return PRODUCTION_SOCKET_URL;
  }

  return normalizeSocketUrl(trimmed, apiBaseUrl || devFallback);
}

const resolvedApiBaseUrl = resolveApiBaseUrl();
const resolvedSocketUrl = resolveSocketUrl({ apiBaseUrl: resolvedApiBaseUrl });

export const env = Object.freeze({
  API_BASE_URL: resolvedApiBaseUrl,
  SOCKET_URL: resolvedSocketUrl,
  APP_NAME: import.meta.env.VITE_APP_NAME || 'UPTIMEGRID',
  GOOGLE_CLIENT_ID: import.meta.env.VITE_GOOGLE_CLIENT_ID || '',
  FIREBASE: Object.freeze({
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
    vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY || '',
  }),
});
