import crypto from 'node:crypto';
import { runInTransaction } from '../config/database.js';
import {
  ERROR_CODES,
  NOTIFICATION_TYPES,
  RESERVATION_STATUS,
  ROLES,
} from '../constants/index.js';
import { Inventory } from '../models/Inventory.model.js';
import { Reservation } from '../models/Reservation.model.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta } from '../utils/apiResponse.js';
import { recordAuditLog } from './audit.service.js';
import { emitDomainEvent } from './eventBus.js';

function generateReservationCode() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `RSV-${datePart}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export async function listReservations(user, query) {
  const { page = 1, limit = 20, status } = query;
  const filter = {};

  if (status) filter.status = status;

  if (user.role !== ROLES.ADMINISTRATOR) {
    if (!user.organizationId) {
      throw new AppError('Organization membership required', 403, ERROR_CODES.FORBIDDEN);
    }
    filter.$or = [
      { requesterOrgId: user.organizationId },
      { supplierOrgId: user.organizationId },
    ];
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    Reservation.find(filter)
      .populate('inventoryId', 'partName partNumber manufacturer condition warehouseName')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Reservation.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function getReservationById(user, reservationId) {
  const reservation = await Reservation.findById(reservationId)
    .populate('inventoryId', 'partName partNumber manufacturer condition warehouseName')
    .lean();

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

  return reservation;
}

/**
 * Atomically reserves inventory stock, preventing overselling under concurrent requests.
 */
export async function createReservation(user, payload, context = {}) {
  if (!user.organizationId) {
    throw new AppError('Organization membership required to reserve inventory', 403, ERROR_CODES.FORBIDDEN);
  }

  const idempotencyKey = payload.idempotencyKey || context.idempotencyKey || null;
  if (idempotencyKey) {
    const existing = await Reservation.findOne({
      requesterOrgId: user.organizationId,
      idempotencyKey,
    }).lean();

    if (existing) {
      return { reservation: existing, idempotentReplay: true };
    }
  }

  const expiresInHours = Number(payload.expiresInHours || 6);
  const expiresAt = new Date(Date.now() + expiresInHours * 60 * 60 * 1000);

  const result = await runInTransaction(async (session) => {
    const sessionOpt = session ? { session } : {};

    // Atomic conditional update: only succeeds if unreserved stock >= requested quantity
    const updatedInventory = await Inventory.findOneAndUpdate(
      {
        _id: payload.inventoryId,
        isActive: true,
        isAvailable: true,
        $expr: {
          $gte: [{ $subtract: ['$quantity', '$reservedQuantity'] }, payload.quantity],
        },
      },
      {
        $inc: { reservedQuantity: payload.quantity },
      },
      { new: true, ...sessionOpt }
    );

    if (!updatedInventory) {
      const exists = await Inventory.findById(payload.inventoryId, null, sessionOpt).lean();
      if (!exists || !exists.isActive) {
        throw new AppError('Inventory record not found or inactive', 404, ERROR_CODES.NOT_FOUND);
      }
      const available = Math.max(0, (exists.quantity || 0) - (exists.reservedQuantity || 0));
      throw new AppError(
        `Insufficient available stock: requested ${payload.quantity}, available ${available}`,
        409,
        ERROR_CODES.INSUFFICIENT_STOCK
      );
    }

    // Update availability flag if fully reserved
    if (updatedInventory.quantity - updatedInventory.reservedQuantity <= 0) {
      await Inventory.updateOne(
        { _id: updatedInventory._id, $expr: { $lte: ['$quantity', '$reservedQuantity'] } },
        { $set: { isAvailable: false } },
        sessionOpt
      );
    }

    const unitPrice = payload.unitPriceOverride ?? updatedInventory.unitPrice;
    const totalAmount = Number((unitPrice * payload.quantity).toFixed(2));

    let createdReservation;
    try {
      const docs = await Reservation.create(
        [
          {
            reservationCode: generateReservationCode(),
            inventoryId: updatedInventory._id,
            supplierOrgId: updatedInventory.organizationId,
            requesterOrgId: user.organizationId,
            emergencyRequestId: payload.emergencyRequestId || null,
            supplierResponseId: payload.supplierResponseId || null,
            resourceTransferId: payload.resourceTransferId || null,
            createdBy: user.id,
            quantity: payload.quantity,
            unitPrice,
            totalAmount,
            currency: updatedInventory.currency || 'INR',
            status: RESERVATION_STATUS.ACTIVE,
            expiresAt,
            notes: payload.notes,
            ...(idempotencyKey ? { idempotencyKey } : {}),
          },
        ],
        sessionOpt
      );
      createdReservation = docs[0];
    } catch (err) {
      // Compensate stock increment if not inside an active replica-set transaction
      if (!session) {
        await Inventory.updateOne(
          { _id: updatedInventory._id, reservedQuantity: { $gte: payload.quantity } },
          { $inc: { reservedQuantity: -payload.quantity }, $set: { isAvailable: true } }
        );
      }
      // Handle concurrent idempotent duplicate key cleanly
      if (err?.code === 11000 && idempotencyKey) {
        const replay = await Reservation.findOne({
          requesterOrgId: user.organizationId,
          idempotencyKey,
        }).lean();
        if (replay) {
          return { reservation: replay, idempotentReplay: true };
        }
      }
      throw err;
    }

    return {
      reservation: createdReservation.toObject(),
      idempotentReplay: false,
    };
  });

  if (!result.idempotentReplay) {
    await recordAuditLog({
      actorUserId: user.id,
      actorRole: user.role,
      organizationId: user.organizationId,
      action: 'RESERVATION_CREATED',
      resourceType: 'Reservation',
      resourceId: result.reservation._id,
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
  const existing = await Reservation.findById(reservationId).lean();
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

  const cancelled = await runInTransaction(async (session) => {
    const sessionOpt = session ? { session } : {};
    const updatedReservation = await Reservation.findOneAndUpdate(
      { _id: reservationId, status: RESERVATION_STATUS.ACTIVE },
      {
        $set: {
          status: RESERVATION_STATUS.CANCELLED,
          cancelledAt: new Date(),
          cancellationReason: reason,
        },
      },
      { new: true, ...sessionOpt }
    );

    if (!updatedReservation) {
      throw new AppError(
        `Reservation cannot be cancelled from status ${existing.status}`,
        409,
        ERROR_CODES.INVALID_STATE_TRANSITION
      );
    }

    await Inventory.findOneAndUpdate(
      {
        _id: updatedReservation.inventoryId,
        reservedQuantity: { $gte: updatedReservation.quantity },
      },
      {
        $inc: { reservedQuantity: -updatedReservation.quantity },
        $set: { isAvailable: true },
      },
      sessionOpt
    );

    return updatedReservation.toObject();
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
  const existing = await Reservation.findById(reservationId).lean();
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

  const fulfilled = await runInTransaction(async (session) => {
    const sessionOpt = session ? { session } : {};
    const updatedReservation = await Reservation.findOneAndUpdate(
      { _id: reservationId, status: RESERVATION_STATUS.ACTIVE },
      {
        $set: {
          status: RESERVATION_STATUS.FULFILLED,
          fulfilledAt: new Date(),
        },
      },
      { new: true, ...sessionOpt }
    );

    if (!updatedReservation) {
      throw new AppError(
        `Reservation cannot be fulfilled from status ${existing.status}`,
        409,
        ERROR_CODES.INVALID_STATE_TRANSITION
      );
    }

    const invUpdate = await Inventory.findOneAndUpdate(
      {
        _id: updatedReservation.inventoryId,
        quantity: { $gte: updatedReservation.quantity },
        reservedQuantity: { $gte: updatedReservation.quantity },
      },
      {
        $inc: {
          quantity: -updatedReservation.quantity,
          reservedQuantity: -updatedReservation.quantity,
        },
      },
      { new: true, ...sessionOpt }
    );

    if (invUpdate && invUpdate.quantity - invUpdate.reservedQuantity <= 0) {
      await Inventory.updateOne(
        { _id: invUpdate._id },
        { $set: { isAvailable: false } },
        sessionOpt
      );
    }

    return updatedReservation.toObject();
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
  const expiredDocs = await Reservation.find({
    status: RESERVATION_STATUS.ACTIVE,
    expiresAt: { $lte: now },
  }).lean();

  let expiredCount = 0;
  for (const doc of expiredDocs) {
    const updated = await Reservation.findOneAndUpdate(
      { _id: doc._id, status: RESERVATION_STATUS.ACTIVE },
      {
        $set: {
          status: RESERVATION_STATUS.EXPIRED,
          cancelledAt: now,
          cancellationReason: 'Reservation TTL expired automatically',
        },
      },
      { new: true }
    );

    if (updated) {
      await Inventory.updateOne(
        {
          _id: updated.inventoryId,
          reservedQuantity: { $gte: updated.quantity },
        },
        {
          $inc: { reservedQuantity: -updated.quantity },
          $set: { isAvailable: true },
        }
      );
      expiredCount += 1;
    }
  }

  return { expiredCount };
}
