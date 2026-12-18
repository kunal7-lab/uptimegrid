import { ERROR_CODES } from '../constants/index.js';
import { Notification } from '../models/Notification.model.js';
import { User } from '../models/User.model.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta } from '../utils/apiResponse.js';
import { logger } from '../utils/logger.js';

export async function createNotificationsForOrgs({
  targetOrgIds = [],
  type,
  title,
  message,
  resourceType,
  resourceId,
  payload = {},
}) {
  const uniqueOrgs = [...new Set((targetOrgIds || []).filter(Boolean).map(String))];
  if (uniqueOrgs.length === 0) return [];

  try {
    const docs = await Notification.insertMany(
      uniqueOrgs.map((orgId) => ({
        recipientOrgId: orgId,
        type,
        title,
        message,
        resourceType,
        resourceId: resourceId ? String(resourceId) : null,
        payload,
      }))
    );
    return docs.map((d) => (typeof d.toObject === 'function' ? d.toObject() : d));
  } catch (err) {
    logger.warn('Failed to persist notifications', { type, error: err?.message });
    return [];
  }
}

export async function listNotifications(user, query) {
  if (!user.organizationId) {
    throw new AppError('Organization membership required', 403, ERROR_CODES.FORBIDDEN);
  }

  const { page = 1, limit = 20, unreadOnly } = query;
  const filter = {
    recipientOrgId: user.organizationId,
    $or: [{ recipientUserId: null }, { recipientUserId: user.id }],
  };
  if (unreadOnly) {
    filter.isRead = false;
  }

  const skip = (page - 1) * limit;
  const [items, total, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ ...filter, isRead: false }),
  ]);

  return {
    items,
    unreadCount,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function markNotificationAsRead(user, notificationId) {
  if (!user.organizationId) {
    throw new AppError('Organization membership required', 403, ERROR_CODES.FORBIDDEN);
  }

  const updated = await Notification.findOneAndUpdate(
    {
      _id: notificationId,
      recipientOrgId: user.organizationId,
    },
    {
      $set: { isRead: true, readAt: new Date() },
    },
    { new: true }
  ).lean();

  if (!updated) {
    throw new AppError('Notification not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return updated;
}

export async function markAllNotificationsAsRead(user) {
  if (!user.organizationId) {
    throw new AppError('Organization membership required', 403, ERROR_CODES.FORBIDDEN);
  }

  const result = await Notification.updateMany(
    {
      recipientOrgId: user.organizationId,
      isRead: false,
    },
    {
      $set: { isRead: true, readAt: new Date() },
    }
  );

  return {
    modifiedCount: result.modifiedCount || 0,
  };
}

export async function registerUserFcmToken(userId, { token, platform = 'web' }) {
  const user = await User.findById(userId).select('+fcmTokens');
  if (!user) {
    throw new AppError('User not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const cleaned = String(token).trim();
  const remaining = (user.fcmTokens || []).filter((item) => item.token !== cleaned);
  remaining.push({ token: cleaned, platform, updatedAt: new Date() });

  // Retain at most 10 active device tokens per user
  user.fcmTokens = remaining.slice(-10);
  await user.save();

  return { registered: true, tokenCount: user.fcmTokens.length };
}

export async function unregisterUserFcmToken(userId, token) {
  const cleaned = String(token).trim();
  await User.updateOne(
    { _id: userId },
    { $pull: { fcmTokens: { token: cleaned } } }
  );
  return { unregistered: true };
}
