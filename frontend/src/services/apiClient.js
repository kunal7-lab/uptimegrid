import axios from 'axios';
import { env } from '../config/env';

const ACCESS_KEY = 'ug_access_token';
const REFRESH_KEY = 'ug_refresh_token';
const USER_KEY = 'ug_user';

export const tokenStorage = {
  getAccessToken() {
    try {
      return localStorage.getItem(ACCESS_KEY);
    } catch {
      return null;
    }
  },
  getRefreshToken() {
    try {
      return localStorage.getItem(REFRESH_KEY);
    } catch {
      return null;
    }
  },
  getUser() {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  },
  setSession({ accessToken, refreshToken, user }) {
    try {
      if (accessToken) localStorage.setItem(ACCESS_KEY, accessToken);
      if (refreshToken) localStorage.setItem(REFRESH_KEY, refreshToken);
      if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch {
      // Ignore storage errors in restricted environments
    }
  },
  clearSession() {
    try {
      localStorage.removeItem(ACCESS_KEY);
      localStorage.removeItem(REFRESH_KEY);
      localStorage.removeItem(USER_KEY);
    } catch {
      // Ignore
    }
  },
};

export function normalizeApiError(error) {
  if (axios.isCancel(error) || error?.code === 'ERR_CANCELED') {
    return {
      status: 0,
      code: 'REQUEST_CANCELED',
      message: 'Request was cancelled',
      details: [],
      isCanceled: true,
      isNetworkError: false,
    };
  }

  if (!error?.response) {
    return {
      status: 0,
      code: 'NETWORK_ERROR',
      message: 'Cannot reach UPTIMEGRID backend server. Verify backend is running.',
      details: [],
      isCanceled: false,
      isNetworkError: true,
    };
  }

  const { status, data } = error.response;
  const apiErr = data?.error || {};
  return {
    status,
    code: apiErr.code || `HTTP_${status}`,
    message: apiErr.message || error.message || 'Request failed',
    details: Array.isArray(apiErr.details) ? apiErr.details : [],
    isCanceled: false,
    isNetworkError: false,
  };
}

let refreshPromise = null;
let sessionExpiredListeners = new Set();

export function onSessionExpired(callback) {
  sessionExpiredListeners.add(callback);
  return () => sessionExpiredListeners.delete(callback);
}

function notifySessionExpired() {
  for (const listener of sessionExpiredListeners) {
    try {
      listener();
    } catch {
      // Ignore subscriber failures
    }
  }
}

export const apiClient = axios.create({
  baseURL: env.API_BASE_URL,
  timeout: 30000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

apiClient.interceptors.request.use((config) => {
  const token = tokenStorage.getAccessToken();
  if (token && !config.headers.Authorization) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

async function coordinateTokenRefresh() {
  if (refreshPromise) {
    return refreshPromise;
  }

  const refreshToken = tokenStorage.getRefreshToken();
  refreshPromise = axios
    .post(
      `${env.API_BASE_URL}/auth/refresh`,
      refreshToken ? { refreshToken } : {},
      { withCredentials: true, timeout: 20000 }
    )
    .then((response) => {
      const payload = response.data?.data;
      if (!payload?.accessToken) {
        throw new Error('Invalid refresh response');
      }
      tokenStorage.setSession({
        accessToken: payload.accessToken,
        refreshToken: payload.refreshToken,
        user: payload.user,
      });
      return payload.accessToken;
    })
    .catch((err) => {
      tokenStorage.clearSession();
      notifySessionExpired();
      throw err;
    })
    .finally(() => {
      refreshPromise = null;
    });

  return refreshPromise;
}

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error?.config;
    const status = error?.response?.status;
    const url = String(originalRequest?.url || '');

    const isAuthAttempt =
      url.includes('/auth/login') ||
      url.includes('/auth/register') ||
      url.includes('/auth/google') ||
      url.includes('/auth/refresh');

    if (status === 401 && originalRequest && !originalRequest._retried && !isAuthAttempt) {
      originalRequest._retried = true;
      try {
        const newAccessToken = await coordinateTokenRefresh();
        originalRequest.headers = originalRequest.headers || {};
        originalRequest.headers.Authorization = `Bearer ${newAccessToken}`;
        return apiClient(originalRequest);
      } catch (refreshError) {
        return Promise.reject(normalizeApiError(refreshError));
      }
    }

    // Retry safe GET requests once on transient 502/503/504
    const isSafeGet = String(originalRequest?.method || '').toUpperCase() === 'GET';
    if (
      isSafeGet &&
      [502, 503, 504].includes(status) &&
      originalRequest &&
      !originalRequest._getRetried
    ) {
      originalRequest._getRetried = true;
      return apiClient(originalRequest);
    }

    return Promise.reject(normalizeApiError(error));
  }
);
