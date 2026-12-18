import crypto from 'node:crypto';
import { prisma, runInTransaction } from '../config/database.js';
import {
  ERROR_CODES,
  NOTIFICATION_TYPES,
  RESERVATION_STATUS,
  ROLES,
} from '../constants/index.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta } from '../utils/apiResponse.js';
import { toReservationDto } from '../utils/prismaMappers.js';
import { recordAuditLog } from './audit.service.js';
import { emitDomainEvent } from './eventBus.js';

function generateReservationCode() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `RSV-${datePart}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export async function listReservations(user, query) {
  const { page = 1, limit = 20, status } = query;
  const where = {};

  if (status) where.status = status;

  if (user.role !== ROLES.ADMINISTRATOR) {
    if (!user.organizationId) {
      throw new AppError('Organization membership required', 403, ERROR_CODES.FORBIDDEN);
    }
    where.OR = [
      { requesterOrgId: user.organizationId },
      { supplierOrgId: user.organizationId },
    ];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    prisma.reservation.findMany({
      where,
      include: {
        inventory: {
          select: {
            id: true,
            partName: true,
            partNumber: true,
            manufacturer: true,
            condition: true,
            warehouseName: true,
            quantity: true,
            reservedQuantity: true,
            lowStockThreshold: true,
            longitude: true,
            latitude: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.reservation.count({ where }),
  ]);

  return {
    items: items.map(toReservationDto),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function getReservationById(user, reservationId) {
  const reservation = await prisma.reservation.findUnique({
    where: { id: reservationId },
    include: {
      inventory: {
        select: {
          id: true,
          partName: true,
          partNumber: true,
          manufacturer: true,
          condition: true,
          warehouseName: true,
          quantity: true,
          reservedQuantity: true,
          lowStockThreshold: true,
          longitude: true,
          latitude: true,
        },
      },
    },
  });

  if (!reservation) {
    throw new AppError('Reservation not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const isParticipant =
    user.role === ROLES.ADMINISTRATOR ||
    (user.organizationId &&
      (String(reservation.requesterOrgId) === String(user.organizationId) ||
        String(reservation.supplierOrgId) === String(user.organizationId)));

  if (!isParticipant) {
    throw new AppError('You do not have access to this reservation', 403, ERROR_CODES.FORBIDDEN);
  }

  return toReservationDto(reservation);
}

/**
 * Atomically reserves inventory stock inside a PostgreSQL ACID transaction using
 * conditional row-level UPDATE, preventing overselling under concurrent requests.
 */
export async function createReservation(user, payload, context = {}) {
  if (!user.organizationId) {
    throw new AppError('Organization membership required to reserve inventory', 403, ERROR_CODES.FORBIDDEN);
  }

  const idempotencyKey = payload.idempotencyKey || context.idempotencyKey || null;
  if (idempotencyKey) {
    const existing = await prisma.reservation.findUnique({
      where: {
        requesterOrgId_idempotencyKey: {
          requesterOrgId: user.organizationId,
          idempotencyKey,
        },
      },
    });

    if (existing) {
      return { reservation: toReservationDto(existing), idempotentReplay: true };
    }
  }

  const expiresInHours = Number(payload.expiresInHours || 6);
  const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);
  const qty = Number(payload.quantity);

  const result = await runInTransaction(async (tx) => {
    const updatedRows = await tx.$queryRaw`
      UPDATE "Inventory"
      SET "reservedQuantity" = "reservedQuantity" + ${qty},
          "isAvailable" = CASE WHEN ("quantity" - ("reservedQuantity" + ${qty})) > 0 THEN true ELSE false END,
          "updatedAt" = NOW()
      WHERE "id" = ${payload.inventoryId}
        AND "isActive" = true
        AND "isAvailable" = true
        AND ("quantity" - "reservedQuantity") >= ${qty}
      RETURNING *
    `;
    const updatedInventory = updatedRows[0] || null;

    if (!updatedInventory) {
      const exists = await tx.inventory.findUnique({
        where: { id: payload.inventoryId },
        select: { id: true, isActive: true, quantity: true, reservedQuantity: true },
      });
      if (!exists || !exists.isActive) {
        throw new AppError('Inventory record not found or inactive', 404, ERROR_CODES.NOT_FOUND);
      }
      const available = Math.max(0, (exists.quantity || 0) - (exists.reservedQuantity || 0));
      throw new AppError(
        `Insufficient available stock: requested ${qty}, available ${available}`,
        409,
        ERROR_CODES.INSUFFICIENT_STOCK
      );
    }

    const unitPrice = payload.unitPriceOverride ?? updatedInventory.unitPrice;
    const totalAmount = Number((unitPrice * qty).toFixed(2));

    try {
      const createdReservation = await tx.reservation.create({
        data: {
          reservationCode: generateReservationCode(),
          inventoryId: updatedInventory.id,
          supplierOrgId: updatedInventory.organizationId,
          requesterOrgId: user.organizationId,
          emergencyRequestId: payload.emergencyRequestId || null,
          supplierResponseId: payload.supplierResponseId || null,
          resourceTransferId: payload.resourceTransferId || null,
          createdById: user.id,
          quantity: qty,
          unitPrice,
          totalAmount,
          currency: updatedInventory.currency || 'INR',
          status: RESERVATION_STATUS.ACTIVE,
          expiresAt,
          notes: payload.notes || null,
          ...(idempotencyKey ? { idempotencyKey } : {}),
        },
      });

      return {
        reservation: toReservationDto(createdReservation),
        idempotentReplay: false,
      };
    } catch (err) {
      if (err?.code === 'P2002' && idempotencyKey) {
        const replay = await tx.reservation.findUnique({
          where: {
            requesterOrgId_idempotencyKey: {
              requesterOrgId: user.organizationId,
              idempotencyKey,
            },
          },
        });
        if (replay) {
          return { reservation: toReservationDto(replay), idempotentReplay: true };
        }
      }
      throw err;
    }
  });

  if (!result.idempotentReplay) {
    await recordAuditLog({
      actorUserId: user.id,
      actorRole: user.role,
      organizationId: user.organizationId,
      action: 'RESERVATION_CREATED',
      resourceType: 'Reservation',
      resourceId: result.reservation.id,
      metadata: {
        inventoryId: payload.inventoryId,
        quantity: payload.quantity,
      },
      ipAddress: context.ipAddress,
      requestId: context.requestId,
    });

    emitDomainEvent(NOTIFICATION_TYPES.RESERVATION_CREATED, {
      reservation: result.reservation,
      targetOrgIds: [
        String(result.reservation.supplierOrgId),
        String(result.reservation.requesterOrgId),
      ],
    });
  }

  return result;
}

export async function cancelReservation(user, reservationId, reason = 'Cancelled by user', context = {}) {
  const existing = await prisma.reservation.findUnique({ where: { id: reservationId } });
  if (!existing) {
    throw new AppError('Reservation not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const isAuthorized =
    user.role === ROLES.ADMINISTRATOR ||
    (user.organizationId &&
      (String(existing.requesterOrgId) === String(user.organizationId) ||
        String(existing.supplierOrgId) === String(user.organizationId)));

  if (!isAuthorized) {
    throw new AppError('Not authorized to cancel this reservation', 403, ERROR_CODES.FORBIDDEN);
  }

  const cancelled = await runInTransaction(async (tx) => {
    const resCount = await tx.reservation.updateMany({
      where: { id: reservationId, status: RESERVATION_STATUS.ACTIVE },
      data: {
        status: RESERVATION_STATUS.CANCELLED,
        cancelledAt: new Date(),
        cancellationReason: reason,
      },
    });

    if (resCount.count === 0) {
      throw new AppError(
        `Reservation cannot be cancelled from status ${existing.status}`,
        409,
        ERROR_CODES.INVALID_STATE_TRANSITION
      );
    }

    const updatedReservation = await tx.reservation.findUnique({ where: { id: reservationId } });

    await tx.$queryRaw`
      UPDATE "Inventory"
      SET "reservedQuantity" = GREATEST(0, "reservedQuantity" - ${updatedReservation.quantity}),
          "isAvailable" = true,
          "updatedAt" = NOW()
      WHERE "id" = ${updatedReservation.inventoryId}
        AND "reservedQuantity" >= ${updatedReservation.quantity}
    `;

    return toReservationDto(updatedReservation);
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'RESERVATION_CANCELLED',
    resourceType: 'Reservation',
    resourceId: reservationId,
    metadata: { reason, releasedQuantity: cancelled.quantity },
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  emitDomainEvent(NOTIFICATION_TYPES.RESERVATION_CANCELLED, {
    reservation: cancelled,
    targetOrgIds: [String(cancelled.supplierOrgId), String(cancelled.requesterOrgId)],
  });

  return cancelled;
}

export async function fulfillReservation(user, reservationId, context = {}) {
  const existing = await prisma.reservation.findUnique({ where: { id: reservationId } });
  if (!existing) {
    throw new AppError('Reservation not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const isAuthorized =
    user.role === ROLES.ADMINISTRATOR ||
    (user.organizationId &&
      (String(existing.supplierOrgId) === String(user.organizationId) ||
        String(existing.requesterOrgId) === String(user.organizationId)));

  if (!isAuthorized) {
    throw new AppError('Not authorized to fulfill this reservation', 403, ERROR_CODES.FORBIDDEN);
  }

  const fulfilled = await runInTransaction(async (tx) => {
    const resCount = await tx.reservation.updateMany({
      where: { id: reservationId, status: RESERVATION_STATUS.ACTIVE },
      data: {
        status: RESERVATION_STATUS.FULFILLED,
        fulfilledAt: new Date(),
      },
    });

    if (resCount.count === 0) {
      throw new AppError(
        `Reservation cannot be fulfilled from status ${existing.status}`,
        409,
        ERROR_CODES.INVALID_STATE_TRANSITION
      );
    }

    const updatedReservation = await tx.reservation.findUnique({ where: { id: reservationId } });
    const qty = updatedReservation.quantity;

    await tx.$queryRaw`
      UPDATE "Inventory"
      SET "quantity" = "quantity" - ${qty},
          "reservedQuantity" = "reservedQuantity" - ${qty},
          "isAvailable" = CASE WHEN ("quantity" - "reservedQuantity") > 0 THEN true ELSE false END,
          "updatedAt" = NOW()
      WHERE "id" = ${updatedReservation.inventoryId}
        AND "quantity" >= ${qty}
        AND "reservedQuantity" >= ${qty}
    `;

    return toReservationDto(updatedReservation);
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'RESERVATION_FULFILLED',
    resourceType: 'Reservation',
    resourceId: reservationId,
    metadata: { fulfilledQuantity: fulfilled.quantity },
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  emitDomainEvent(NOTIFICATION_TYPES.RESERVATION_FULFILLED, {
    reservation: fulfilled,
    targetOrgIds: [String(fulfilled.supplierOrgId), String(fulfilled.requesterOrgId)],
  });

  return fulfilled;
}

export async function expireStaleReservations(now = new Date()) {
  const expiredDocs = await prisma.reservation.findMany({
    where: {
      status: RESERVATION_STATUS.ACTIVE,
      expiresAt: { lte: now },
    },
  });

  let expiredCount = 0;
  for (const doc of expiredDocs) {
    const expired = await runInTransaction(async (tx) => {
      const updated = await tx.reservation.updateMany({
        where: { id: doc.id, status: RESERVATION_STATUS.ACTIVE },
        data: {
          status: RESERVATION_STATUS.EXPIRED,
          cancelledAt: now,
          cancellationReason: 'Reservation TTL expired automatically',
        },
      });
      if (updated.count === 0) return false;

      await tx.$queryRaw`
        UPDATE "Inventory"
        SET "reservedQuantity" = GREATEST(0, "reservedQuantity" - ${doc.quantity}),
            "isAvailable" = true,
            "updatedAt" = NOW()
        WHERE "id" = ${doc.inventoryId}
          AND "reservedQuantity" >= ${doc.quantity}
      `;
      return true;
    });

    if (expired) expiredCount += 1;
  }

  return { expiredCount };
}
