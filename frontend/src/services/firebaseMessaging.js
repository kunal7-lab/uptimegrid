import { getApps, initializeApp } from 'firebase/app';
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { env } from '../config/env';
import { notificationApi } from './api';

const FCM_TOKEN_STORAGE_KEY = 'ug_fcm_token';

export function getFirebaseClientConfig(config = env.FIREBASE) {
  return {
    apiKey: config?.apiKey || '',
    authDomain: config?.authDomain || '',
    projectId: config?.projectId || '',
    storageBucket: config?.storageBucket || '',
    messagingSenderId: config?.messagingSenderId || '',
    appId: config?.appId || '',
  };
}

export function isFirebaseConfigured(config = env.FIREBASE) {
  const cfg = getFirebaseClientConfig(config);
  return Boolean(cfg.apiKey && cfg.projectId && cfg.messagingSenderId && cfg.appId);
}

export function getStoredFcmToken() {
  try {
    return localStorage.getItem(FCM_TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function getOrInitFirebaseApp(config = env.FIREBASE) {
  if (!isFirebaseConfigured(config)) return null;
  const existing = getApps();
  if (existing.length > 0) return existing[0];
  return initializeApp(getFirebaseClientConfig(config));
}

function buildServiceWorkerUrl(config = env.FIREBASE) {
  const cfg = getFirebaseClientConfig(config);
  const query = new URLSearchParams(cfg).toString();
  return `/firebase-messaging-sw.js?${query}`;
}

export async function registerFcmPushNotifications({
  config = env.FIREBASE,
  api = notificationApi,
} = {}) {
  if (!isFirebaseConfigured(config)) {
    return { enabled: false, reason: 'FIREBASE_CONFIG_MISSING' };
  }
  if (!config?.vapidKey) {
    return { enabled: false, reason: 'VAPID_KEY_MISSING' };
  }
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    !('serviceWorker' in navigator)
  ) {
    return { enabled: false, reason: 'BROWSER_UNSUPPORTED' };
  }

  const supported = await isSupported().catch(() => false);
  if (!supported) {
    return { enabled: false, reason: 'FCM_UNSUPPORTED' };
  }

  const permission = await window.Notification.requestPermission();
  if (permission !== 'granted') {
    return { enabled: false, reason: 'PERMISSION_DENIED', permission };
  }

  const registration = await navigator.serviceWorker.register(buildServiceWorkerUrl(config));
  const app = getOrInitFirebaseApp(config);
  const messaging = getMessaging(app);

  const token = await getToken(messaging, {
    vapidKey: config.vapidKey,
    serviceWorkerRegistration: registration,
  });

  if (!token) {
    return { enabled: false, reason: 'TOKEN_EMPTY' };
  }

  await api.registerFcmToken({ token, platform: 'web' });
  try {
    localStorage.setItem(FCM_TOKEN_STORAGE_KEY, token);
  } catch {
    // Ignore storage quota errors
  }

  return { enabled: true, token };
}

export async function unregisterFcmPushNotifications({ api = notificationApi } = {}) {
  const token = getStoredFcmToken();
  if (token) {
    try {
      await api.unregisterFcmToken(token);
    } catch {
      // Ignore unregister errors when clearing client state
    }
  }
  try {
    localStorage.removeItem(FCM_TOKEN_STORAGE_KEY);
  } catch {
    // Ignore
  }
  return { unregistered: true };
}

export async function subscribeForegroundFcmMessages(callback, { config = env.FIREBASE } = {}) {
  if (!isFirebaseConfigured(config) || typeof window === 'undefined') {
    return () => {};
  }
  const supported = await isSupported().catch(() => false);
  if (!supported) return () => {};

  const app = getOrInitFirebaseApp(config);
  if (!app) return () => {};

  const messaging = getMessaging(app);
  return onMessage(messaging, callback);
}
