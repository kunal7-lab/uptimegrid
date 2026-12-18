import { Server } from 'socket.io';
import { prisma } from '../config/database.js';
import { env } from '../config/env.js';
import { NOTIFICATION_TYPES, ROLES } from '../constants/index.js';
import { domainEvents } from '../services/eventBus.js';
import { sendFcmNotificationsForOrgs } from '../services/fcm.service.js';
import { createNotificationsForOrgs } from '../services/notification.service.js';
import { verifyAccessToken } from '../utils/jwt.js';
import { logger } from '../utils/logger.js';
import { isValidEntityId } from '../validators/common.validator.js';

let ioInstance = null;
let listenersBound = false;

function buildNotificationMeta(type, data) {
  switch (type) {
    case NOTIFICATION_TYPES.EMERGENCY_REQUEST_CREATED:
      return {
        socketEvent: 'emergency:created',
        title: `New Emergency SOS: ${data.request?.partName || 'Spare Part'}`,
        message: `Request ${data.request?.requestCode} needs ${data.request?.requiredQuantity} unit(s) (${data.request?.urgency}).`,
        resourceType: 'EmergencyRequest',
        resourceId: data.request?._id,
        payload: { requestCode: data.request?.requestCode, urgency: data.request?.urgency },
      };
    case NOTIFICATION_TYPES.SUPPLIER_RESPONSE_SUBMITTED:
      return {
        socketEvent: 'emergency:response',
        title: `New Quotation for ${data.request?.requestCode || 'SOS'}`,
        message: `A supplier quoted ${data.response?.quotedUnitPrice} ${data.response?.currency || 'INR'} (dispatch ~${data.response?.estimatedDispatchHours}h).`,
        resourceType: 'EmergencyRequest',
        resourceId: data.request?._id,
        payload: { responseId: data.response?._id },
      };
    case NOTIFICATION_TYPES.QUOTATION_ACCEPTED:
      return {
        socketEvent: 'emergency:accepted',
        title: `Quotation Accepted (${data.request?.requestCode})`,
        message: 'A supplier quotation was accepted and inventory has been reserved.',
        resourceType: 'EmergencyRequest',
        resourceId: data.request?._id,
        payload: { reservationId: data.reservation?._id || null },
      };
    case NOTIFICATION_TYPES.DISPATCH_UPDATED:
      return {
        socketEvent: 'emergency:dispatch',
        title: `Dispatch Update (${data.request?.requestCode})`,
        message: 'Spare part shipment has been dispatched.',
        resourceType: 'EmergencyRequest',
        resourceId: data.request?._id,
        payload: { dispatchDetails: data.request?.dispatchDetails },
      };
    case NOTIFICATION_TYPES.REQUEST_STATUS_CHANGED:
      return {
        socketEvent: 'emergency:status',
        title: `Request Status: ${data.request?.status}`,
        message: `Emergency request ${data.request?.requestCode} moved to ${data.request?.status}.`,
        resourceType: 'EmergencyRequest',
        resourceId: data.request?._id,
        payload: { status: data.request?.status },
      };
    case NOTIFICATION_TYPES.RESERVATION_CREATED:
    case NOTIFICATION_TYPES.RESERVATION_CANCELLED:
    case NOTIFICATION_TYPES.RESERVATION_FULFILLED:
      return {
        socketEvent: 'reservation:updated',
        title: `Reservation ${data.reservation?.status}`,
        message: `Reservation ${data.reservation?.reservationCode} is now ${data.reservation?.status}.`,
        resourceType: 'Reservation',
        resourceId: data.reservation?._id,
        payload: { status: data.reservation?.status, quantity: data.reservation?.quantity },
      };
    case NOTIFICATION_TYPES.STOCK_CONFIRMED:
      return {
        socketEvent: 'inventory:stock_confirmed',
        title: `Stock Confirmed: ${data.inventory?.partNumber || 'Item'}`,
        message: `Stock availability confirmed (${data.inventory?.availableQuantity ?? data.inventory?.quantity} units).`,
        resourceType: 'Inventory',
        resourceId: data.inventory?._id,
        payload: { inventoryId: data.inventory?._id },
      };
    case NOTIFICATION_TYPES.RESOURCE_TRANSFER_REQUESTED:
    case NOTIFICATION_TYPES.RESOURCE_TRANSFER_UPDATED:
      return {
        socketEvent: 'resource:transfer',
        title: `Resource Sharing ${data.transfer?.status}`,
        message: `Transfer ${data.transfer?.transferCode} is ${data.transfer?.status}.`,
        resourceType: 'ResourceTransfer',
        resourceId: data.transfer?._id,
        payload: { status: data.transfer?.status },
      };
    default:
      return null;
  }
}

export async function authenticateSocket(socket, next) {
  try {
    const authHeader = socket.handshake.headers?.authorization;
    const rawToken =
      socket.handshake.auth?.token ||
      (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : null);

    if (!rawToken) {
      return next(new Error('UNAUTHORIZED: Authentication token required'));
    }

    const payload = verifyAccessToken(rawToken);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, name: true, role: true, organizationId: true, isActive: true },
    });
    if (!user || !user.isActive) {
      return next(new Error('UNAUTHORIZED: Account inactive or not found'));
    }

    socket.data.user = {
      id: String(user.id),
      name: user.name,
      role: user.role,
      organizationId: user.organizationId ? String(user.organizationId) : null,
    };
    return next();
  } catch (err) {
    return next(new Error(`UNAUTHORIZED: ${err.message}`));
  }
}

function bindDomainEventListeners() {
  if (listenersBound) return;
  listenersBound = true;

  for (const eventType of Object.values(NOTIFICATION_TYPES)) {
    domainEvents.on(eventType, async (data) => {
      const meta = buildNotificationMeta(eventType, data);
      if (!meta) return;

      const targetOrgIds = [...new Set((data.targetOrgIds || []).filter(Boolean).map(String))];
      const createdNotifications = await createNotificationsForOrgs({
        targetOrgIds,
        type: eventType,
        title: meta.title,
        message: meta.message,
        resourceType: meta.resourceType,
        resourceId: meta.resourceId,
        payload: meta.payload,
      });

      sendFcmNotificationsForOrgs({
        targetOrgIds,
        type: eventType,
        title: meta.title,
        message: meta.message,
        resourceType: meta.resourceType,
        resourceId: meta.resourceId,
      }).catch((err) => {
        logger.warn('FCM dispatch failed', { error: err?.message });
      });

      if (!ioInstance) return;

      for (const orgId of targetOrgIds) {
        ioInstance.to(`org:${orgId}`).emit(meta.socketEvent, {
          type: eventType,
          resourceType: meta.resourceType,
          resourceId: meta.resourceId ? String(meta.resourceId) : null,
          payload: meta.payload,
          timestamp: new Date().toISOString(),
        });

        const matchingNotification = createdNotifications.find(
          (n) => String(n.recipientOrgId) === orgId
        );
        if (matchingNotification) {
          ioInstance.to(`org:${orgId}`).emit('notification:new', matchingNotification);
        }
      }

      if (meta.resourceType === 'EmergencyRequest' && meta.resourceId) {
        ioInstance.to(`request:${meta.resourceId}`).emit(meta.socketEvent, {
          type: eventType,
          resourceId: String(meta.resourceId),
          payload: meta.payload,
          timestamp: new Date().toISOString(),
        });
      }
    });
  }
}

export function initializeSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin(origin, callback) {
        if (!origin) return callback(null, true);
        if (env.allowedOrigins.includes(origin) || env.allowedOrigins.includes('*')) {
          return callback(null, true);
        }
        return callback(new Error('Not allowed by CORS'));
      },
      credentials: true,
    },
  });

  io.use(authenticateSocket);

  io.on('connection', (socket) => {
    const user = socket.data.user;
    socket.join(`user:${user.id}`);
    if (user.organizationId) {
      socket.join(`org:${user.organizationId}`);
    }

    socket.emit('connected', {
      userId: user.id,
      organizationId: user.organizationId,
      rooms: [`user:${user.id}`, ...(user.organizationId ? [`org:${user.organizationId}`] : [])],
    });

    socket.on('join:request', async ({ requestId }, ack) => {
      try {
        if (!requestId || !isValidEntityId(requestId)) {
          return ack?.({ ok: false, error: 'Invalid requestId' });
        }
        const reqDoc = await prisma.emergencyRequest.findUnique({
          where: { id: String(requestId) },
          select: {
            id: true,
            requesterOrgId: true,
            acceptedSupplierOrgId: true,
            notifiedSupplierOrgIds: true,
          },
        });
        if (!reqDoc) {
          return ack?.({ ok: false, error: 'Request not found' });
        }
        const orgId = user.organizationId;
        const authorized =
          user.role === ROLES.ADMINISTRATOR ||
          (orgId &&
            (String(reqDoc.requesterOrgId) === orgId ||
              String(reqDoc.acceptedSupplierOrgId) === orgId ||
              (reqDoc.notifiedSupplierOrgIds || []).some((id) => String(id) === orgId)));

        if (!authorized) {
          return ack?.({ ok: false, error: 'Forbidden' });
        }
        socket.join(`request:${requestId}`);
        return ack?.({ ok: true, room: `request:${requestId}` });
      } catch (err) {
        logger.warn('Socket join:request error', { error: err?.message });
        return ack?.({ ok: false, error: 'Failed to join room' });
      }
    });
  });

  ioInstance = io;
  bindDomainEventListeners();
  return io;
}

export function getSocketServer() {
  return ioInstance;
}
