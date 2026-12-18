import crypto from 'node:crypto';
import { prisma, runInTransaction } from '../config/database.js';
import {
  EMERGENCY_STATUS,
  EMERGENCY_TRANSITIONS,
  ERROR_CODES,
  NOTIFICATION_TYPES,
  RESERVATION_STATUS,
  ROLES,
} from '../constants/index.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta } from '../utils/apiResponse.js';
import { normalizePartNumber, parseTechnicalSpecsInput } from '../utils/partNormalizer.js';
import {
  normalizeJsonArray,
  normalizeJsonObject,
  toEmergencyRequestDto,
  toReservationDto,
  toSupplierResponseDto,
} from '../utils/prismaMappers.js';
import { recordAuditLog } from './audit.service.js';
import { emitDomainEvent } from './eventBus.js';
import {
  cancelReservation,
  createReservation,
  fulfillReservation,
} from './reservation.service.js';
import { searchSparePartsAndInventory } from './search.service.js';

function generateRequestCode() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  return `SOS-${datePart}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

export function isValidEmergencyTransition(fromStatus, toStatus) {
  const allowed = EMERGENCY_TRANSITIONS[fromStatus] || [];
  return allowed.includes(toStatus);
}

export function assertEmergencyTransition(fromStatus, toStatus) {
  if (!isValidEmergencyTransition(fromStatus, toStatus)) {
    throw new AppError(
      `Invalid emergency request status transition from ${fromStatus} to ${toStatus}`,
      409,
      ERROR_CODES.INVALID_STATE_TRANSITION
    );
  }
}

export async function createEmergencyRequest(user, payload, context = {}) {
  if (!user.organizationId) {
    throw new AppError(
      'Organization membership is required to create an emergency request',
      403,
      ERROR_CODES.FORBIDDEN
    );
  }

  const idempotencyKey = payload.idempotencyKey || context.idempotencyKey || null;
  if (idempotencyKey) {
    const existing = await prisma.emergencyRequest.findUnique({
      where: {
        requesterOrgId_idempotencyKey: {
          requesterOrgId: user.organizationId,
          idempotencyKey,
        },
      },
    });
    if (existing) {
      return { request: toEmergencyRequestDto(existing), discoveredMatches: [], idempotentReplay: true };
    }
  }

  const org = await prisma.organization.findUnique({ where: { id: user.organizationId } });
  if (!org) {
    throw new AppError('Requester organization not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const longitude = payload.coordinates ? Number(payload.coordinates.longitude) : org.longitude;
  const latitude = payload.coordinates ? Number(payload.coordinates.latitude) : org.latitude;

  const maxDeliveryHours = payload.maxDeliveryHours || 6;
  const deliveryDeadline = payload.deliveryDeadline
    ? new Date(payload.deliveryDeadline)
    : new Date(Date.now() + maxDeliveryHours * 60 * 60 * 1000);

  let discoveredMatches = [];
  let notifiedSupplierOrgIds = [];
  try {
    const searchResult = await searchSparePartsAndInventory({
      partName: payload.partName,
      partNumber: payload.partNumber,
      manufacturer: payload.manufacturer,
      category: payload.category,
      machineModel: payload.machineModel,
      technicalSpecs: payload.technicalSpecs,
      quantity: payload.requiredQuantity,
      maxDeliveryHours,
      coordinates: { longitude, latitude },
      radiusKm: payload.searchRadiusKm || 150,
    });
    discoveredMatches = [
      ...searchResult.buckets.exactMatches,
      ...searchResult.buckets.potentialMatches,
    ].slice(0, 10);
    notifiedSupplierOrgIds = [
      ...new Set(
        discoveredMatches
          .map((m) => m.organizationId)
          .filter((orgId) => orgId && String(orgId) !== String(user.organizationId))
      ),
    ];
  } catch {
    discoveredMatches = [];
  }

  const created = await prisma.emergencyRequest.create({
    data: {
      requestCode: generateRequestCode(),
      requesterOrgId: user.organizationId,
      createdById: user.id,
      title: payload.title || `Emergency: ${payload.partName}`,
      description: payload.description || null,
      machineModel: payload.machineModel || null,
      partName: payload.partName,
      partNumber: payload.partNumber || null,
      normalizedPartNumber: payload.partNumber ? normalizePartNumber(payload.partNumber) : null,
      manufacturer: payload.manufacturer || null,
      category: payload.category || null,
      technicalSpecs: parseTechnicalSpecsInput(payload.technicalSpecs),
      requiredQuantity: payload.requiredQuantity,
      urgency: payload.urgency,
      deliveryDeadline,
      maxDeliveryHours,
      longitude,
      latitude,
      address: payload.address || {
        line1: org.address?.line1,
        city: org.address?.city,
        state: org.address?.state,
        industrialZone: org.address?.industrialZone,
      },
      downtimeCostPerHour: payload.downtimeCostPerHour ?? 0,
      baselineProcurementHours: payload.baselineProcurementHours ?? 24,
      proposedProcurementHours: payload.proposedProcurementHours ?? maxDeliveryHours,
      elapsedDowntimeHours: payload.elapsedDowntimeHours ?? 0,
      estimatedRepairHours: payload.estimatedRepairHours ?? 2,
      status: EMERGENCY_STATUS.OPEN,
      notifiedSupplierOrgIds,
      images: payload.images || [],
      statusHistory: [
        {
          from: null,
          to: EMERGENCY_STATUS.OPEN,
          changedBy: user.id,
          reason: 'Emergency request created',
          timestamp: new Date().toISOString(),
        },
      ],
      expiresAt: new Date(deliveryDeadline.getTime() + 12 * 60 * 60 * 1000),
      ...(idempotencyKey ? { idempotencyKey } : {}),
    },
  });

  const dto = toEmergencyRequestDto(created);

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'EMERGENCY_REQUEST_CREATED',
    resourceType: 'EmergencyRequest',
    resourceId: dto.id,
    metadata: {
      requestCode: dto.requestCode,
      urgency: dto.urgency,
      notifiedSuppliersCount: notifiedSupplierOrgIds.length,
    },
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  emitDomainEvent(NOTIFICATION_TYPES.EMERGENCY_REQUEST_CREATED, {
    request: dto,
    targetOrgIds: notifiedSupplierOrgIds.map(String),
  });

  return {
    request: dto,
    discoveredMatches,
    idempotentReplay: false,
  };
}

export async function listEmergencyRequests(user, query) {
  const { page = 1, limit = 20, status, urgency, scope } = query;
  const where = {};

  if (status) where.status = status;
  if (urgency) where.urgency = urgency;

  if (user.role !== ROLES.ADMINISTRATOR) {
    if (!user.organizationId) {
      throw new AppError('Organization membership required', 403, ERROR_CODES.FORBIDDEN);
    }

    if (user.role === ROLES.MAINTENANCE_ENGINEER) {
      where.requesterOrgId = user.organizationId;
    } else if (scope === 'mine') {
      where.OR = [
        { requesterOrgId: user.organizationId },
        { acceptedSupplierOrgId: user.organizationId },
      ];
    } else {
      where.OR = [
        { requesterOrgId: user.organizationId },
        { acceptedSupplierOrgId: user.organizationId },
        { notifiedSupplierOrgIds: { has: user.organizationId } },
        { status: { in: [EMERGENCY_STATUS.OPEN, EMERGENCY_STATUS.QUOTED] } },
      ];
    }
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    prisma.emergencyRequest.findMany({
      where,
      include: {
        requesterOrg: {
          select: { id: true, name: true, type: true, address: true, longitude: true, latitude: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.emergencyRequest.count({ where }),
  ]);

  return {
    items: items.map(toEmergencyRequestDto),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function getEmergencyRequestById(user, requestId) {
  const reqDoc = await prisma.emergencyRequest.findUnique({
    where: { id: requestId },
    include: {
      requesterOrg: {
        select: {
          id: true,
          name: true,
          type: true,
          address: true,
          contactPhone: true,
          longitude: true,
          latitude: true,
        },
      },
      acceptedResponse: true,
      activeReservation: true,
    },
  });

  if (!reqDoc) {
    throw new AppError('Emergency request not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const orgId = user.organizationId ? String(user.organizationId) : null;
  const isRequester = orgId && String(reqDoc.requesterOrgId) === orgId;
  const isAcceptedSupplier = orgId && String(reqDoc.acceptedSupplierOrgId) === orgId;
  const isNotifiedSupplier =
    orgId && (reqDoc.notifiedSupplierOrgIds || []).some((id) => String(id) === orgId);
  const isOpenNetworkFeed =
    (user.role === ROLES.SUPPLIER || user.role === ROLES.WAREHOUSE_MANAGER) &&
    [EMERGENCY_STATUS.OPEN, EMERGENCY_STATUS.QUOTED].includes(reqDoc.status);

  if (
    user.role !== ROLES.ADMINISTRATOR &&
    !isRequester &&
    !isAcceptedSupplier &&
    !isNotifiedSupplier &&
    !isOpenNetworkFeed
  ) {
    throw new AppError('You do not have access to this emergency request', 403, ERROR_CODES.FORBIDDEN);
  }

  const responseWhere = { emergencyRequestId: requestId };
  if (user.role !== ROLES.ADMINISTRATOR && !isRequester && orgId) {
    responseWhere.supplierOrgId = orgId;
  }

  const responses = await prisma.supplierResponse.findMany({
    where: responseWhere,
    include: {
      supplier: {
        select: {
          id: true,
          displayName: true,
          verificationStatus: true,
          averageDispatchHours: true,
          longitude: true,
          latitude: true,
        },
      },
    },
    orderBy: { createdAt: 'desc' },
  });

  return {
    request: toEmergencyRequestDto(reqDoc),
    responses: responses.map(toSupplierResponseDto),
  };
}

export async function submitSupplierResponse(user, requestId, payload, context = {}) {
  if (!user.organizationId) {
    throw new AppError('Organization membership required to respond', 403, ERROR_CODES.FORBIDDEN);
  }

  const emergencyReq = await prisma.emergencyRequest.findUnique({ where: { id: requestId } });
  if (!emergencyReq) {
    throw new AppError('Emergency request not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (String(emergencyReq.requesterOrgId) === String(user.organizationId)) {
    throw new AppError(
      'Requester organization cannot submit a supplier quotation to its own emergency request',
      400,
      ERROR_CODES.BAD_REQUEST
    );
  }

  if (![EMERGENCY_STATUS.OPEN, EMERGENCY_STATUS.QUOTED].includes(emergencyReq.status)) {
    throw new AppError(
      `Cannot submit quotation when emergency request is ${emergencyReq.status}`,
      409,
      ERROR_CODES.INVALID_STATE_TRANSITION
    );
  }

  if (payload.inventoryId) {
    const inv = await prisma.inventory.findUnique({ where: { id: payload.inventoryId } });
    if (!inv || String(inv.organizationId) !== String(user.organizationId)) {
      throw new AppError(
        'Referenced inventory item does not belong to your organization',
        403,
        ERROR_CODES.FORBIDDEN
      );
    }
    if (payload.confirmedInStock) {
      await prisma.inventory.update({
        where: { id: inv.id },
        data: {
          lastStockConfirmedAt: new Date(),
          stockConfirmationCount: { increment: 1 },
        },
      });
    }
  }

  const existingQuote = await prisma.supplierResponse.findUnique({
    where: {
      emergencyRequestId_supplierOrgId: {
        emergencyRequestId: requestId,
        supplierOrgId: user.organizationId,
      },
    },
  });

  if (existingQuote) {
    throw new AppError(
      'Your organization has already submitted a quotation for this emergency request',
      409,
      ERROR_CODES.CONFLICT
    );
  }

  const supplierProfile = await prisma.supplierProfile.findUnique({
    where: { organizationId: user.organizationId },
  });

  const { responseDoc, updatedEmergencyReq } = await runInTransaction(async (tx) => {
    const createdResp = await tx.supplierResponse.create({
      data: {
        emergencyRequestId: requestId,
        supplierOrgId: user.organizationId,
        supplierId: supplierProfile?.id || null,
        inventoryId: payload.inventoryId || null,
        respondedById: user.id,
        quotedUnitPrice: payload.quotedUnitPrice,
        currency: payload.currency || 'INR',
        availableQuantity: payload.availableQuantity,
        confirmedInStock: payload.confirmedInStock ?? true,
        estimatedDispatchHours: payload.estimatedDispatchHours,
        notes: payload.notes || null,
        status: 'SUBMITTED',
      },
    });

    let nextReq = emergencyReq;
    if (emergencyReq.status === EMERGENCY_STATUS.OPEN) {
      assertEmergencyTransition(EMERGENCY_STATUS.OPEN, EMERGENCY_STATUS.QUOTED);
      const history = normalizeJsonArray(emergencyReq.statusHistory);
      history.push({
        from: EMERGENCY_STATUS.OPEN,
        to: EMERGENCY_STATUS.QUOTED,
        changedBy: user.id,
        reason: 'First supplier quotation received',
        timestamp: new Date().toISOString(),
      });
      nextReq = await tx.emergencyRequest.update({
        where: { id: requestId },
        data: {
          status: EMERGENCY_STATUS.QUOTED,
          statusHistory: history,
        },
      });
    }

    return { responseDoc: createdResp, updatedEmergencyReq: nextReq };
  });

  const respDto = toSupplierResponseDto(responseDoc);
  const reqDto = toEmergencyRequestDto(updatedEmergencyReq);

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'SUPPLIER_RESPONSE_SUBMITTED',
    resourceType: 'SupplierResponse',
    resourceId: respDto.id,
    metadata: { emergencyRequestId: requestId },
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  emitDomainEvent(NOTIFICATION_TYPES.SUPPLIER_RESPONSE_SUBMITTED, {
    request: reqDto,
    response: respDto,
    targetOrgIds: [String(reqDto.requesterOrgId)],
  });

  return respDto;
}

export async function acceptSupplierResponse(user, requestId, payload, context = {}) {
  const existingReq = await prisma.emergencyRequest.findUnique({ where: { id: requestId } });
  if (!existingReq) {
    throw new AppError('Emergency request not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const isRequester =
    user.organizationId && String(existingReq.requesterOrgId) === String(user.organizationId);
  if (!isRequester && user.role !== ROLES.ADMINISTRATOR) {
    throw new AppError(
      'Only the requesting organization can accept a quotation',
      403,
      ERROR_CODES.FORBIDDEN
    );
  }

  if (
    existingReq.status === EMERGENCY_STATUS.RESERVED &&
    String(existingReq.acceptedResponseId) === String(payload.responseId)
  ) {
    const reservation = existingReq.activeReservationId
      ? await prisma.reservation.findUnique({ where: { id: existingReq.activeReservationId } })
      : null;
    return {
      request: toEmergencyRequestDto(existingReq),
      reservation: reservation ? toReservationDto(reservation) : null,
      idempotentReplay: true,
    };
  }

  if (![EMERGENCY_STATUS.OPEN, EMERGENCY_STATUS.QUOTED].includes(existingReq.status)) {
    throw new AppError(
      `Cannot accept quotation when request is ${existingReq.status}`,
      409,
      ERROR_CODES.INVALID_STATE_TRANSITION
    );
  }

  const chosenResponse = await prisma.supplierResponse.findFirst({
    where: {
      id: payload.responseId,
      emergencyRequestId: requestId,
      status: 'SUBMITTED',
    },
  });

  if (!chosenResponse) {
    throw new AppError(
      'Valid submitted supplier quotation not found for this request',
      404,
      ERROR_CODES.NOT_FOUND
    );
  }

  // Atomic SQL claim prevents duplicate quotation acceptance under concurrent requests
  const lockedReq = await runInTransaction(async (tx) => {
    const current = await tx.emergencyRequest.findUnique({ where: { id: requestId } });
    const nextHistory = [
      ...normalizeJsonArray(current?.statusHistory),
      {
        from: existingReq.status,
        to: EMERGENCY_STATUS.RESERVED,
        changedBy: user.id,
        reason: `Accepted quotation ${chosenResponse.id}`,
        timestamp: new Date().toISOString(),
      },
    ];
    const updatedCount = await tx.emergencyRequest.updateMany({
      where: {
        id: requestId,
        status: { in: [EMERGENCY_STATUS.OPEN, EMERGENCY_STATUS.QUOTED] },
        acceptedResponseId: null,
      },
      data: {
        status: EMERGENCY_STATUS.RESERVED,
        acceptedResponseId: chosenResponse.id,
        acceptedSupplierOrgId: chosenResponse.supplierOrgId,
        proposedProcurementHours: chosenResponse.estimatedDispatchHours,
        statusHistory: nextHistory,
      },
    });
    if (updatedCount.count === 0) return null;
    return tx.emergencyRequest.findUnique({ where: { id: requestId } });
  });

  if (!lockedReq) {
    throw new AppError(
      'Quotation acceptance conflicted with another concurrent acceptance or status change',
      409,
      ERROR_CODES.CONFLICT
    );
  }

  let reservation = null;
  let finalReq = lockedReq;
  if (chosenResponse.inventoryId) {
    try {
      const rsvResult = await createReservation(
        {
          id: user.id,
          role: user.role,
          organizationId: String(existingReq.requesterOrgId),
        },
        {
          inventoryId: String(chosenResponse.inventoryId),
          quantity: existingReq.requiredQuantity,
          unitPriceOverride: chosenResponse.quotedUnitPrice,
          emergencyRequestId: String(existingReq.id),
          supplierResponseId: String(chosenResponse.id),
          expiresInHours:
            payload.expiresInHours || Math.max(6, Math.ceil(existingReq.maxDeliveryHours * 2)),
          idempotencyKey: payload.idempotencyKey || `accept-${requestId}-${chosenResponse.id}`,
        },
        context
      );
      reservation = rsvResult.reservation;
      finalReq = await prisma.emergencyRequest.update({
        where: { id: lockedReq.id },
        data: { activeReservationId: reservation.id },
      });
    } catch (err) {
      const rollbackHistory = [
        ...normalizeJsonArray(lockedReq.statusHistory),
        {
          from: EMERGENCY_STATUS.RESERVED,
          to: existingReq.status,
          changedBy: user.id,
          reason: `Rolled back acceptance because stock reservation failed: ${err.message}`,
          timestamp: new Date().toISOString(),
        },
      ];
      await prisma.emergencyRequest.updateMany({
        where: { id: requestId, acceptedResponseId: chosenResponse.id },
        data: {
          status: existingReq.status,
          acceptedResponseId: null,
          acceptedSupplierOrgId: null,
          statusHistory: rollbackHistory,
        },
      });
      throw err;
    }
  }

  await Promise.all([
    prisma.supplierResponse.update({
      where: { id: chosenResponse.id },
      data: { status: 'ACCEPTED' },
    }),
    prisma.supplierResponse.updateMany({
      where: {
        emergencyRequestId: requestId,
        id: { not: chosenResponse.id },
        status: 'SUBMITTED',
      },
      data: { status: 'REJECTED' },
    }),
  ]);

  const finalDto = toEmergencyRequestDto(finalReq);

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'EMERGENCY_QUOTATION_ACCEPTED',
    resourceType: 'EmergencyRequest',
    resourceId: finalDto.id,
    metadata: {
      responseId: chosenResponse.id,
      reservationId: reservation?.id || null,
    },
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  emitDomainEvent(NOTIFICATION_TYPES.QUOTATION_ACCEPTED, {
    request: finalDto,
    reservation,
    targetOrgIds: [String(chosenResponse.supplierOrgId), String(existingReq.requesterOrgId)],
  });

  return {
    request: finalDto,
    reservation,
    idempotentReplay: false,
  };
}

export async function cancelEmergencyRequest(user, requestId, reason = 'Cancelled by requester', context = {}) {
  const emergencyReq = await prisma.emergencyRequest.findUnique({ where: { id: requestId } });
  if (!emergencyReq) {
    throw new AppError('Emergency request not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const isRequester =
    user.organizationId && String(emergencyReq.requesterOrgId) === String(user.organizationId);
  if (!isRequester && user.role !== ROLES.ADMINISTRATOR) {
    throw new AppError('Only the requesting organization can cancel this request', 403, ERROR_CODES.FORBIDDEN);
  }

  assertEmergencyTransition(emergencyReq.status, EMERGENCY_STATUS.CANCELLED);
  const previousStatus = emergencyReq.status;

  if (emergencyReq.activeReservationId) {
    const rsv = await prisma.reservation.findUnique({
      where: { id: emergencyReq.activeReservationId },
    });
    if (rsv && rsv.status === RESERVATION_STATUS.ACTIVE) {
      await cancelReservation(user, String(rsv.id), `Emergency request cancelled: ${reason}`, context);
    }
  }

  const nextHistory = [
    ...normalizeJsonArray(emergencyReq.statusHistory),
    {
      from: previousStatus,
      to: EMERGENCY_STATUS.CANCELLED,
      changedBy: user.id,
      reason,
      timestamp: new Date().toISOString(),
    },
  ];

  const updated = await prisma.emergencyRequest.update({
    where: { id: requestId },
    data: {
      status: EMERGENCY_STATUS.CANCELLED,
      statusHistory: nextHistory,
    },
  });

  const dto = toEmergencyRequestDto(updated);

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'EMERGENCY_REQUEST_CANCELLED',
    resourceType: 'EmergencyRequest',
    resourceId: dto.id,
    metadata: { previousStatus, reason },
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  const targetOrgIds = [
    String(dto.requesterOrgId),
    ...(dto.acceptedSupplierOrgId ? [String(dto.acceptedSupplierOrgId)] : []),
  ];
  emitDomainEvent(NOTIFICATION_TYPES.REQUEST_STATUS_CHANGED, {
    request: dto,
    targetOrgIds,
  });

  return dto;
}

export async function updateEmergencyRequestStatus(user, requestId, payload, context = {}) {
  const emergencyReq = await prisma.emergencyRequest.findUnique({ where: { id: requestId } });
  if (!emergencyReq) {
    throw new AppError('Emergency request not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const orgId = user.organizationId ? String(user.organizationId) : null;
  const isRequester = orgId && String(emergencyReq.requesterOrgId) === orgId;
  const isAcceptedSupplier = orgId && String(emergencyReq.acceptedSupplierOrgId) === orgId;
  const isAdmin = user.role === ROLES.ADMINISTRATOR;

  const nextStatus = payload.status;
  assertEmergencyTransition(emergencyReq.status, nextStatus);

  if (nextStatus === EMERGENCY_STATUS.DISPATCHED && !isAcceptedSupplier && !isAdmin) {
    throw new AppError(
      'Only the accepted supplier organization can mark the request as DISPATCHED',
      403,
      ERROR_CODES.FORBIDDEN
    );
  }

  if (
    [EMERGENCY_STATUS.DELIVERED, EMERGENCY_STATUS.CLOSED].includes(nextStatus) &&
    !isRequester &&
    !isAdmin
  ) {
    throw new AppError(
      'Only the requesting organization can confirm DELIVERED or CLOSED status',
      403,
      ERROR_CODES.FORBIDDEN
    );
  }

  if (nextStatus === EMERGENCY_STATUS.EXPIRED && !isAdmin && !isRequester) {
    throw new AppError('Not authorized to expire this request', 403, ERROR_CODES.FORBIDDEN);
  }

  const previousStatus = emergencyReq.status;
  let nextDispatchDetails = emergencyReq.dispatchDetails
    ? normalizeJsonObject(emergencyReq.dispatchDetails)
    : null;

  if (nextStatus === EMERGENCY_STATUS.DISPATCHED) {
    nextDispatchDetails = {
      ...(nextDispatchDetails || {}),
      ...(payload.dispatchDetails || {}),
      dispatchedAt: new Date().toISOString(),
    };
  }

  if (nextStatus === EMERGENCY_STATUS.DELIVERED) {
    nextDispatchDetails = {
      ...(nextDispatchDetails || {}),
      ...(payload.dispatchDetails || {}),
      deliveredAt: new Date().toISOString(),
    };

    if (emergencyReq.activeReservationId) {
      const rsv = await prisma.reservation.findUnique({
        where: { id: emergencyReq.activeReservationId },
      });
      if (rsv && rsv.status === RESERVATION_STATUS.ACTIVE) {
        await fulfillReservation(user, String(rsv.id), context);
      }
    }
  }

  const nextHistory = [
    ...normalizeJsonArray(emergencyReq.statusHistory),
    {
      from: previousStatus,
      to: nextStatus,
      changedBy: user.id,
      reason: payload.reason || `Transitioned to ${nextStatus}`,
      timestamp: new Date().toISOString(),
    },
  ];

  const updated = await prisma.emergencyRequest.update({
    where: { id: requestId },
    data: {
      status: nextStatus,
      ...(nextDispatchDetails ? { dispatchDetails: nextDispatchDetails } : {}),
      statusHistory: nextHistory,
    },
  });

  const dto = toEmergencyRequestDto(updated);

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'EMERGENCY_STATUS_UPDATED',
    resourceType: 'EmergencyRequest',
    resourceId: dto.id,
    metadata: { from: previousStatus, to: nextStatus },
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  const eventType =
    nextStatus === EMERGENCY_STATUS.DISPATCHED
      ? NOTIFICATION_TYPES.DISPATCH_UPDATED
      : NOTIFICATION_TYPES.REQUEST_STATUS_CHANGED;

  const targetOrgIds = [
    String(dto.requesterOrgId),
    ...(dto.acceptedSupplierOrgId ? [String(dto.acceptedSupplierOrgId)] : []),
  ];
  emitDomainEvent(eventType, {
    request: dto,
    targetOrgIds,
  });

  return dto;
}
