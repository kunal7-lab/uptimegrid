import crypto from 'node:crypto';
import {
  ERROR_CODES,
  INVENTORY_SOURCE_TYPES,
  NOTIFICATION_TYPES,
  RESOURCE_TRANSFER_STATUS,
  ROLES,
} from '../constants/index.js';
import { Inventory } from '../models/Inventory.model.js';
import { ResourceTransfer } from '../models/ResourceTransfer.model.js';
import { AppError } from '../utils/AppError.js';
import { recordAuditLog } from './audit.service.js';
import { emitDomainEvent } from './eventBus.js';
import { createInventoryItem, listInventory } from './inventory.service.js';
import { createReservation } from './reservation.service.js';

function generateTransferCode() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `SHR-${datePart}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export async function listSharedResources(query) {
  return listInventory({
    ...query,
    sourceType: INVENTORY_SOURCE_TYPES.SHARED_RESOURCE,
  });
}

export async function createSharedResource(user, payload, context = {}) {
  return createInventoryItem(
    user,
    {
      ...payload,
      isSharedResource: true,
    },
    context
  );
}

export async function requestSharedResourceTransfer(user, inventoryId, payload, context = {}) {
  if (!user.organizationId) {
    throw new AppError('Organization membership required to request shared resources', 403, ERROR_CODES.FORBIDDEN);
  }

  const idempotencyKey = payload.idempotencyKey || context.idempotencyKey || null;
  if (idempotencyKey) {
    const existing = await ResourceTransfer.findOne({
      requesterOrgId: user.organizationId,
      idempotencyKey,
    }).lean();
    if (existing) {
      return { transfer: existing, reservation: null, idempotentReplay: true };
    }
  }

  const resource = await Inventory.findById(inventoryId).lean();
  if (!resource || !resource.isActive || !resource.isSharedResource) {
    throw new AppError('Shared industrial resource not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (String(resource.organizationId) === String(user.organizationId)) {
    throw new AppError('Cannot request a resource transfer from your own organization', 400, ERROR_CODES.BAD_REQUEST);
  }

  const available = Math.max(0, (resource.quantity || 0) - (resource.reservedQuantity || 0));
  if (available < payload.quantity) {
    throw new AppError(
      `Insufficient shared resource quantity: requested ${payload.quantity}, available ${available}`,
      409,
      ERROR_CODES.INSUFFICIENT_STOCK
    );
  }

  const requiresApproval = resource.sharingConditions?.approvalRequired !== false;

  const transfer = await ResourceTransfer.create({
    transferCode: generateTransferCode(),
    inventoryId: resource._id,
    ownerOrgId: resource.organizationId,
    requesterOrgId: user.organizationId,
    requestedBy: user.id,
    quantity: payload.quantity,
    purpose: payload.purpose,
    expectedReturnDate: payload.expectedReturnDate ? new Date(payload.expectedReturnDate) : null,
    status: requiresApproval ? RESOURCE_TRANSFER_STATUS.PENDING : RESOURCE_TRANSFER_STATUS.RESERVED,
    ...(idempotencyKey ? { idempotencyKey } : {}),
  });

  let reservation = null;
  if (!requiresApproval) {
    const rsv = await createReservation(
      user,
      {
        inventoryId: String(resource._id),
        quantity: payload.quantity,
        resourceTransferId: String(transfer._id),
        expiresInHours: payload.expiresInHours || 24,
        notes: `Shared resource transfer ${transfer.transferCode}`,
        idempotencyKey: `transfer-${transfer._id}`,
      },
      context
    );
    reservation = rsv.reservation;
    transfer.reservationId = reservation._id;
    await transfer.save();
  }

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'RESOURCE_TRANSFER_REQUESTED',
    resourceType: 'ResourceTransfer',
    resourceId: transfer._id,
    metadata: { inventoryId, quantity: payload.quantity },
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  emitDomainEvent(NOTIFICATION_TYPES.RESOURCE_TRANSFER_REQUESTED, {
    transfer: transfer.toObject(),
    targetOrgIds: [String(resource.organizationId)],
  });

  return {
    transfer: transfer.toObject(),
    reservation,
    idempotentReplay: false,
  };
}

export async function decideSharedResourceTransfer(user, transferId, payload, context = {}) {
  const transfer = await ResourceTransfer.findById(transferId);
  if (!transfer) {
    throw new AppError('Resource transfer request not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const isOwner =
    user.organizationId && String(transfer.ownerOrgId) === String(user.organizationId);
  if (!isOwner && user.role !== ROLES.ADMINISTRATOR) {
    throw new AppError('Only the resource owner organization can approve or reject transfers', 403, ERROR_CODES.FORBIDDEN);
  }

  if (transfer.status !== RESOURCE_TRANSFER_STATUS.PENDING) {
    throw new AppError(
      `Cannot ${payload.action.toLowerCase()} transfer from status ${transfer.status}`,
      409,
      ERROR_CODES.INVALID_STATE_TRANSITION
    );
  }

  let reservation = null;
  if (payload.action === 'APPROVE') {
    const rsv = await createReservation(
      {
        id: String(transfer.requestedBy),
        role: user.role,
        organizationId: String(transfer.requesterOrgId),
      },
      {
        inventoryId: String(transfer.inventoryId),
        quantity: transfer.quantity,
        resourceTransferId: String(transfer._id),
        expiresInHours: payload.expiresInHours || 24,
        notes: `Approved shared resource ${transfer.transferCode}`,
        idempotencyKey: `transfer-approve-${transfer._id}`,
      },
      context
    );
    reservation = rsv.reservation;
    transfer.status = RESOURCE_TRANSFER_STATUS.RESERVED;
    transfer.reservationId = reservation._id;
    transfer.approvedBy = user.id;
  } else {
    transfer.status = RESOURCE_TRANSFER_STATUS.REJECTED;
    transfer.approvedBy = user.id;
  }

  transfer.decisionNotes = payload.decisionNotes;
  await transfer.save();

  emitDomainEvent(NOTIFICATION_TYPES.RESOURCE_TRANSFER_UPDATED, {
    transfer: transfer.toObject(),
    reservation,
    targetOrgIds: [String(transfer.requesterOrgId), String(transfer.ownerOrgId)],
  });

  return {
    transfer: transfer.toObject(),
    reservation,
  };
}
