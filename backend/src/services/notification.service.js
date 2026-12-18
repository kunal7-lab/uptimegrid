import { prisma } from '../config/database.js';
import { ERROR_CODES } from '../constants/index.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta } from '../utils/apiResponse.js';
import { logger } from '../utils/logger.js';
import { toNotificationDto } from '../utils/prismaMappers.js';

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
    const created = await Promise.all(
      uniqueOrgs.map((orgId) =>
        prisma.notification.create({
          data: {
            recipientOrgId: orgId,
            type,
            title,
            message,
            resourceType: resourceType || null,
            resourceId: resourceId ? String(resourceId) : null,
            payload: payload || {},
          },
        })
      )
    );
    return created.map(toNotificationDto);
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
  const where = {
    recipientOrgId: user.organizationId,
    OR: [{ recipientUserId: null }, { recipientUserId: user.id }],
    ...(unreadOnly ? { isRead: false } : {}),
  };

  const skip = (page - 1) * limit;
  const [items, total, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.notification.count({ where }),
    prisma.notification.count({
      where: {
        recipientOrgId: user.organizationId,
        OR: [{ recipientUserId: null }, { recipientUserId: user.id }],
        isRead: false,
      },
    }),
  ]);

  return {
    items: items.map(toNotificationDto),
    unreadCount,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function markNotificationAsRead(user, notificationId) {
  if (!user.organizationId) {
    throw new AppError('Organization membership required', 403, ERROR_CODES.FORBIDDEN);
  }

  const existing = await prisma.notification.findFirst({
    where: {
      id: notificationId,
      recipientOrgId: user.organizationId,
    },
  });

  if (!existing) {
    throw new AppError('Notification not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const updated = await prisma.notification.update({
    where: { id: existing.id },
    data: { isRead: true, readAt: new Date() },
  });

  return toNotificationDto(updated);
}

export async function markAllNotificationsAsRead(user) {
  if (!user.organizationId) {
    throw new AppError('Organization membership required', 403, ERROR_CODES.FORBIDDEN);
  }

  const result = await prisma.notification.updateMany({
    where: {
      recipientOrgId: user.organizationId,
      isRead: false,
    },
    data: { isRead: true, readAt: new Date() },
  });

  return {
    modifiedCount: result.count || 0,
  };
}

export async function registerUserFcmToken(userId, { token, platform = 'web' }) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } });
  if (!user) {
    throw new AppError('User not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const cleaned = String(token).trim();
  await prisma.userFcmToken.upsert({
    where: { userId_token: { userId, token: cleaned } },
    create: { userId, token: cleaned, platform },
    update: { platform, updatedAt: new Date() },
  });

  // Retain at most 10 active device tokens per user
  const allTokens = await prisma.userFcmToken.findMany({
    where: { userId },
    orderBy: { updatedAt: 'desc' },
    select: { id: true },
  });
  if (allTokens.length > 10) {
    const staleIds = allTokens.slice(10).map((t) => t.id);
    await prisma.userFcmToken.deleteMany({ where: { id: { in: staleIds } } });
  }

  return { registered: true, tokenCount: Math.min(allTokens.length, 10) };
}

export async function unregisterUserFcmToken(userId, token) {
  const cleaned = String(token || '').trim();
  if (!cleaned) return { unregistered: false };

  await prisma.userFcmToken.deleteMany({
    where: { userId, token: cleaned },
  });
  return { unregistered: true };
}
