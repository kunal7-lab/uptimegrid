import {
  listNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  registerUserFcmToken,
  unregisterUserFcmToken,
} from '../services/notification.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function getNotifications(req, res) {
  const result = await listNotifications(req.user, req.validatedQuery || req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Notifications retrieved successfully',
    data: {
      notifications: result.items,
      unreadCount: result.unreadCount,
    },
    meta: { pagination: result.meta },
  });
}

export async function markRead(req, res) {
  const notification = await markNotificationAsRead(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Notification marked as read',
    data: { notification },
  });
}

export async function markAllRead(req, res) {
  const result = await markAllNotificationsAsRead(req.user);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'All notifications marked as read',
    data: result,
  });
}

export async function registerFcmToken(req, res) {
  const result = await registerUserFcmToken(req.user.id, req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Push notification device token registered',
    data: result,
  });
}

export async function unregisterFcmToken(req, res) {
  const result = await unregisterUserFcmToken(req.user.id, req.body.token);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Push notification device token removed',
    data: result,
  });
}
