import crypto from 'node:crypto';
import { prisma } from '../config/database.js';
import {
  ERROR_CODES,
  INVENTORY_SOURCE_TYPES,
  NOTIFICATION_TYPES,
  RESOURCE_TRANSFER_STATUS,
  ROLES,
} from '../constants/index.js';
import { AppError } from '../utils/AppError.js';
import { toResourceTransferDto } from '../utils/prismaMappers.js';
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
    const existing = await prisma.resourceTransfer.findUnique({
      where: {
        requesterOrgId_idempotencyKey: {
          requesterOrgId: user.organizationId,
          idempotencyKey,
        },
      },
    });
    if (existing) {
      return { transfer: toResourceTransferDto(existing), reservation: null, idempotentReplay: true };
    }
  }

  const resource = await prisma.inventory.findUnique({ where: { id: inventoryId } });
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

  let transfer = await prisma.resourceTransfer.create({
    data: {
      transferCode: generateTransferCode(),
      inventoryId: resource.id,
      ownerOrgId: resource.organizationId,
      requesterOrgId: user.organizationId,
      requestedById: user.id,
      quantity: payload.quantity,
      purpose: payload.purpose,
      expectedReturnDate: payload.expectedReturnDate ? new Date(payload.expectedReturnDate) : null,
      status: requiresApproval ? RESOURCE_TRANSFER_STATUS.PENDING : RESOURCE_TRANSFER_STATUS.RESERVED,
      ...(idempotencyKey ? { idempotencyKey } : {}),
    },
  });

  let reservation = null;
  if (!requiresApproval) {
    const rsv = await createReservation(
      user,
      {
        inventoryId: String(resource.id),
        quantity: payload.quantity,
        resourceTransferId: String(transfer.id),
        expiresInHours: payload.expiresInHours || 24,
        notes: `Shared resource transfer ${transfer.transferCode}`,
        idempotencyKey: `transfer-${transfer.id}`,
      },
      context
    );
    reservation = rsv.reservation;
    transfer = await prisma.resourceTransfer.update({
      where: { id: transfer.id },
      data: { reservationId: reservation.id },
    });
  }

  const transferDto = toResourceTransferDto(transfer);

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'RESOURCE_TRANSFER_REQUESTED',
    resourceType: 'ResourceTransfer',
    resourceId: transferDto.id,
    metadata: { inventoryId, quantity: payload.quantity },
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  emitDomainEvent(NOTIFICATION_TYPES.RESOURCE_TRANSFER_REQUESTED, {
    transfer: transferDto,
    targetOrgIds: [String(resource.organizationId)],
  });

  return {
    transfer: transferDto,
    reservation,
    idempotentReplay: false,
  };
}

export async function decideSharedResourceTransfer(user, transferId, payload, context = {}) {
  const transfer = await prisma.resourceTransfer.findUnique({ where: { id: transferId } });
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
  let updateData = {
    approvedById: user.id,
    decisionNotes: payload.decisionNotes || null,
  };

  if (payload.action === 'APPROVE') {
    const rsv = await createReservation(
      {
        id: String(transfer.requestedById),
        role: user.role,
        organizationId: String(transfer.requesterOrgId),
      },
      {
        inventoryId: String(transfer.inventoryId),
        quantity: transfer.quantity,
        resourceTransferId: String(transfer.id),
        expiresInHours: payload.expiresInHours || 24,
        notes: `Approved shared resource ${transfer.transferCode}`,
        idempotencyKey: `transfer-approve-${transfer.id}`,
      },
      context
    );
    reservation = rsv.reservation;
    updateData = {
      ...updateData,
      status: RESOURCE_TRANSFER_STATUS.RESERVED,
      reservationId: reservation.id,
    };
  } else {
    updateData.status = RESOURCE_TRANSFER_STATUS.REJECTED;
  }

  const updated = await prisma.resourceTransfer.update({
    where: { id: transferId },
    data: updateData,
  });

  const transferDto = toResourceTransferDto(updated);

  emitDomainEvent(NOTIFICATION_TYPES.RESOURCE_TRANSFER_UPDATED, {
    transfer: transferDto,
    reservation,
    targetOrgIds: [String(transferDto.requesterOrgId), String(transferDto.ownerOrgId)],
  });

  return {
    transfer: transferDto,
    reservation,
  };
}
