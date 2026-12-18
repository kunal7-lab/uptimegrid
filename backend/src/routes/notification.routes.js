import { Router } from 'express';
import * as notificationController from '../controllers/notification.controller.js';
import { authenticate, requireOrganization } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  listNotificationsQuerySchema,
  registerFcmTokenSchema,
  unregisterFcmTokenSchema,
} from '../validators/analytics.validator.js';
import { idParamSchema } from '../validators/common.validator.js';

const router = Router();

router.use(authenticate);

router.post(
  '/fcm-token',
  validate({ body: registerFcmTokenSchema }),
  notificationController.registerFcmToken
);

router.delete(
  '/fcm-token',
  validate({ body: unregisterFcmTokenSchema }),
  notificationController.unregisterFcmToken
);

router.use(requireOrganization);

router.get(
  '/',
  validate({ query: listNotificationsQuerySchema }),
  notificationController.getNotifications
);

router.patch('/read-all', notificationController.markAllRead);

router.patch(
  '/:id/read',
  validate({ params: idParamSchema }),
  notificationController.markRead
);

export default router;
