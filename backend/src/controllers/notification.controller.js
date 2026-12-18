import {
  listNotifications,
  markAllNotificationsAsRead,
  markNotificationAsRead,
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
