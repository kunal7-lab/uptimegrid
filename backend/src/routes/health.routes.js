import { Router } from 'express';
import { getDatabaseStatus } from '../config/database.js';
import { env } from '../config/env.js';
import { ERROR_CODES } from '../constants/index.js';
import { isCloudinaryConfigured } from '../services/cloudinary.service.js';
import { sendError, sendSuccess } from '../utils/apiResponse.js';

const router = Router();

router.get('/health', (_req, res) => {
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Service is healthy',
    data: {
      status: 'ok',
      service: 'uptimegrid-backend',
      version: '1.0.0',
      apiVersion: env.API_VERSION,
      environment: env.NODE_ENV,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
  });
});

router.get('/ready', (_req, res) => {
  const db = getDatabaseStatus();
  if (!db.connected) {
    return sendError(res, {
      statusCode: 503,
      code: ERROR_CODES.SERVICE_UNAVAILABLE,
      message: 'Service is not ready: database disconnected',
      details: [{ component: 'database', state: db.state }],
    });
  }

  return sendSuccess(res, {
    statusCode: 200,
    message: 'Service is ready',
    data: {
      status: 'ready',
      database: db,
      aiConfigured: Boolean(env.GEMINI_API_KEY),
      googleAuthConfigured: Boolean(env.GOOGLE_CLIENT_ID),
      fcmConfigured: Boolean(
        env.FIREBASE_PROJECT_ID && env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY
      ),
      cloudinaryConfigured: isCloudinaryConfigured(),
      timestamp: new Date().toISOString(),
    },
  });
});

export default router;
