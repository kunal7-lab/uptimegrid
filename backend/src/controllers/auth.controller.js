import { env } from '../config/env.js';
import {
  authenticateWithGoogle,
  changeUserPassword,
  getCurrentUserProfile,
  loginUser,
  logoutSession,
  registerUser,
  rotateRefreshSession,
  updateUserProfile,
} from '../services/auth.service.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { parseDurationMs } from '../utils/jwt.js';

function getRequestContext(req) {
  return {
    userAgent: req.headers['user-agent'],
    ipAddress: req.ip,
    requestId: req.id,
  };
}

function setRefreshCookie(res, refreshToken) {
  res.cookie('refreshToken', refreshToken, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/api',
    maxAge: parseDurationMs(env.JWT_REFRESH_EXPIRES_IN),
  });
}

export async function register(req, res) {
  const result = await registerUser(req.body, getRequestContext(req));
  setRefreshCookie(res, result.refreshToken);

  return sendSuccess(res, {
    statusCode: 201,
    message: 'User registered successfully',
    data: {
      user: result.user,
      organization: result.organization,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    },
  });
}

export async function login(req, res) {
  const result = await loginUser(req.body, getRequestContext(req));
  setRefreshCookie(res, result.refreshToken);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Login successful',
    data: {
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    },
  });
}

export async function googleLogin(req, res) {
  const result = await authenticateWithGoogle(req.body, getRequestContext(req));
  setRefreshCookie(res, result.refreshToken);

  return sendSuccess(res, {
    statusCode: 200,
    message: result.isNewUser ? 'Account created via Google Sign-In' : 'Google login successful',
    data: {
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
      isNewUser: result.isNewUser,
    },
  });
}

export async function refresh(req, res) {
  const token = req.body?.refreshToken || req.cookies?.refreshToken;
  const result = await rotateRefreshSession(token, getRequestContext(req));
  setRefreshCookie(res, result.refreshToken);

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Session refreshed successfully',
    data: {
      user: result.user,
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    },
  });
}

export async function logout(req, res) {
  const token = req.body?.refreshToken || req.cookies?.refreshToken;
  await logoutSession(token, req.user?.id || null, getRequestContext(req));

  res.clearCookie('refreshToken', {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/api',
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Logged out successfully',
    data: null,
  });
}

export async function getMe(req, res) {
  const user = await getCurrentUserProfile(req.user.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Current user profile retrieved',
    data: { user },
  });
}

export async function updateProfile(req, res) {
  const user = await updateUserProfile(req.user.id, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Profile updated successfully',
    data: { user },
  });
}

export async function changePassword(req, res) {
  const result = await changeUserPassword(req.user.id, req.body, getRequestContext(req));
  res.clearCookie('refreshToken', {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAME_SITE,
    path: '/api',
  });

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Password changed successfully. Please sign in again.',
    data: result,
  });
}
