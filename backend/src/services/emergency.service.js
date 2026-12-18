import crypto from 'node:crypto';
import {
  EMERGENCY_STATUS,
  EMERGENCY_TRANSITIONS,
  ERROR_CODES,
  NOTIFICATION_TYPES,
  RESERVATION_STATUS,
  ROLES,
} from '../constants/index.js';
import { EmergencyRequest } from '../models/EmergencyRequest.model.js';
import { Inventory } from '../models/Inventory.model.js';
import { Organization } from '../models/Organization.model.js';
import { Reservation } from '../models/Reservation.model.js';
import { SupplierProfile } from '../models/SupplierProfile.model.js';
import { SupplierResponse } from '../models/SupplierResponse.model.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta } from '../utils/apiResponse.js';
import { normalizePartNumber, parseTechnicalSpecsInput } from '../utils/partNormalizer.js';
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
    const existing = await EmergencyRequest.findOne({
      requesterOrgId: user.organizationId,
      idempotencyKey,
    }).lean();
    if (existing) {
      return { request: existing, discoveredMatches: [], idempotentReplay: true };
    }
  }

  const org = await Organization.findById(user.organizationId).lean();
  if (!org) {
    throw new AppError('Requester organization not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const coordinates = payload.coordinates
    ? [payload.coordinates.longitude, payload.coordinates.latitude]
    : org.location.coordinates;

  const maxDeliveryHours = payload.maxDeliveryHours || 6;
  const deliveryDeadline = payload.deliveryDeadline
    ? new Date(payload.deliveryDeadline)
    : new Date(Date.now() + maxDeliveryHours * 60 * 60 * 1000);

  // Discover relevant suppliers & inventory candidates for immediate routing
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
      coordinates: { longitude: coordinates[0], latitude: coordinates[1] },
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

  const requestDoc = await EmergencyRequest.create({
    requestCode: generateRequestCode(),
    requesterOrgId: user.organizationId,
    createdBy: user.id,
    title: payload.title || `Emergency: ${payload.partName}`,
    description: payload.description,
    machineModel: payload.machineModel,
    partName: payload.partName,
    partNumber: payload.partNumber,
    normalizedPartNumber: payload.partNumber ? normalizePartNumber(payload.partNumber) : undefined,
    manufacturer: payload.manufacturer,
    category: payload.category,
    technicalSpecs: parseTechnicalSpecsInput(payload.technicalSpecs),
    requiredQuantity: payload.requiredQuantity,
    urgency: payload.urgency,
    deliveryDeadline,
    maxDeliveryHours,
    factoryLocation: { type: 'Point', coordinates },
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
      },
    ],
    expiresAt: new Date(deliveryDeadline.getTime() + 12 * 60 * 60 * 1000),
    ...(idempotencyKey ? { idempotencyKey } : {}),
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'EMERGENCY_REQUEST_CREATED',
    resourceType: 'EmergencyRequest',
    resourceId: requestDoc._id,
    metadata: {
      requestCode: requestDoc.requestCode,
      urgency: requestDoc.urgency,
      notifiedSuppliersCount: notifiedSupplierOrgIds.length,
    },
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  emitDomainEvent(NOTIFICATION_TYPES.EMERGENCY_REQUEST_CREATED, {
    request: requestDoc.toObject(),
    targetOrgIds: notifiedSupplierOrgIds.map(String),
  });

  return {
    request: requestDoc.toObject(),
    discoveredMatches,
    idempotentReplay: false,
  };
}

export async function listEmergencyRequests(user, query) {
  const { page = 1, limit = 20, status, urgency, scope } = query;
  const filter = {};

  if (status) filter.status = status;
  if (urgency) filter.urgency = urgency;

  if (user.role !== ROLES.ADMINISTRATOR) {
    if (!user.organizationId) {
      throw new AppError('Organization membership required', 403, ERROR_CODES.FORBIDDEN);
    }

    if (user.role === ROLES.MAINTENANCE_ENGINEER) {
      filter.requesterOrgId = user.organizationId;
    } else if (scope === 'mine') {
      filter.$or = [
        { requesterOrgId: user.organizationId },
        { acceptedSupplierOrgId: user.organizationId },
      ];
    } else {
      // Suppliers & Warehouse Managers can view their own requests, notified requests, or open network SOS
      filter.$or = [
        { requesterOrgId: user.organizationId },
        { acceptedSupplierOrgId: user.organizationId },
        { notifiedSupplierOrgIds: user.organizationId },
        { status: { $in: [EMERGENCY_STATUS.OPEN, EMERGENCY_STATUS.QUOTED] } },
      ];
    }
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    EmergencyRequest.find(filter)
      .populate('requesterOrgId', 'name type address')
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    EmergencyRequest.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function getEmergencyRequestById(user, requestId) {
  const reqDoc = await EmergencyRequest.findById(requestId)
    .populate('requesterOrgId', 'name type address contactPhone')
    .populate('acceptedResponseId')
    .populate('activeReservationId')
    .lean();

  if (!reqDoc) {
    throw new AppError('Emergency request not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const orgId = user.organizationId ? String(user.organizationId) : null;
  const isRequester = orgId && String(reqDoc.requesterOrgId?._id || reqDoc.requesterOrgId) === orgId;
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

  const responseFilter = { emergencyRequestId: requestId };
  if (
    user.role !== ROLES.ADMINISTRATOR &&
    !isRequester &&
    orgId
  ) {
    // Suppliers only see their own quotations on a request, never competitors' prices
    responseFilter.supplierOrgId = orgId;
  }

  const responses = await SupplierResponse.find(responseFilter)
    .populate('supplierId', 'displayName verificationStatus averageDispatchHours')
    .sort({ createdAt: -1 })
    .lean();

  return {
    request: reqDoc,
    responses,
  };
}

export async function submitSupplierResponse(user, requestId, payload, context = {}) {
  if (!user.organizationId) {
    throw new AppError('Organization membership required to respond', 403, ERROR_CODES.FORBIDDEN);
  }

  const emergencyReq = await EmergencyRequest.findById(requestId);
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
    const inv = await Inventory.findById(payload.inventoryId).lean();
    if (!inv || String(inv.organizationId) !== String(user.organizationId)) {
      throw new AppError(
        'Referenced inventory item does not belong to your organization',
        403,
        ERROR_CODES.FORBIDDEN
      );
    }
    if (payload.confirmedInStock) {
      await Inventory.updateOne(
        { _id: inv._id },
        { $set: { lastStockConfirmedAt: new Date() }, $inc: { stockConfirmationCount: 1 } }
      );
    }
  }

  const existingQuote = await SupplierResponse.findOne({
    emergencyRequestId: requestId,
    supplierOrgId: user.organizationId,
  }).lean();

  if (existingQuote) {
    throw new AppError(
      'Your organization has already submitted a quotation for this emergency request',
      409,
      ERROR_CODES.CONFLICT
    );
  }

  const supplierProfile = await SupplierProfile.findOne({
    organizationId: user.organizationId,
  }).lean();

  const responseDoc = await SupplierResponse.create({
    emergencyRequestId: requestId,
    supplierOrgId: user.organizationId,
    supplierId: supplierProfile?._id || null,
    inventoryId: payload.inventoryId || null,
    respondedBy: user.id,
    quotedUnitPrice: payload.quotedUnitPrice,
    currency: payload.currency || 'INR',
    availableQuantity: payload.availableQuantity,
    confirmedInStock: payload.confirmedInStock ?? true,
    estimatedDispatchHours: payload.estimatedDispatchHours,
    notes: payload.notes,
    status: 'SUBMITTED',
  });

  if (emergencyReq.status === EMERGENCY_STATUS.OPEN) {
    assertEmergencyTransition(EMERGENCY_STATUS.OPEN, EMERGENCY_STATUS.QUOTED);
    emergencyReq.status = EMERGENCY_STATUS.QUOTED;
    emergencyReq.statusHistory.push({
      from: EMERGENCY_STATUS.OPEN,
      to: EMERGENCY_STATUS.QUOTED,
      changedBy: user.id,
      reason: 'First supplier quotation received',
    });
    await emergencyReq.save();
  }

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'SUPPLIER_RESPONSE_SUBMITTED',
    resourceType: 'SupplierResponse',
    resourceId: responseDoc._id,
    metadata: { emergencyRequestId: requestId },
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  emitDomainEvent(NOTIFICATION_TYPES.SUPPLIER_RESPONSE_SUBMITTED, {
    request: emergencyReq.toObject(),
    response: responseDoc.toObject(),
    targetOrgIds: [String(emergencyReq.requesterOrgId)],
  });

  return responseDoc.toObject();
}

export async function acceptSupplierResponse(user, requestId, payload, context = {}) {
  const existingReq = await EmergencyRequest.findById(requestId).lean();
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

  // Idempotent replay if already accepted with the exact same responseId
  if (
    existingReq.status === EMERGENCY_STATUS.RESERVED &&
    String(existingReq.acceptedResponseId) === String(payload.responseId)
  ) {
    const reservation = existingReq.activeReservationId
      ? await Reservation.findById(existingReq.activeReservationId).lean()
      : null;
    return { request: existingReq, reservation, idempotentReplay: true };
  }

  if (![EMERGENCY_STATUS.OPEN, EMERGENCY_STATUS.QUOTED].includes(existingReq.status)) {
    throw new AppError(
      `Cannot accept quotation when request is ${existingReq.status}`,
      409,
      ERROR_CODES.INVALID_STATE_TRANSITION
    );
  }

  const chosenResponse = await SupplierResponse.findOne({
    _id: payload.responseId,
    emergencyRequestId: requestId,
    status: 'SUBMITTED',
  });

  if (!chosenResponse) {
    throw new AppError('Valid submitted supplier quotation not found for this request', 404, ERROR_CODES.NOT_FOUND);
  }

  // Atomically claim acceptedResponseId to prevent duplicate acceptance race conditions
  const lockedReq = await EmergencyRequest.findOneAndUpdate(
    {
      _id: requestId,
      status: { $in: [EMERGENCY_STATUS.OPEN, EMERGENCY_STATUS.QUOTED] },
      acceptedResponseId: null,
    },
    {
      $set: {
        status: EMERGENCY_STATUS.RESERVED,
        acceptedResponseId: chosenResponse._id,
        acceptedSupplierOrgId: chosenResponse.supplierOrgId,
        proposedProcurementHours: chosenResponse.estimatedDispatchHours,
      },
      $push: {
        statusHistory: {
          from: existingReq.status,
          to: EMERGENCY_STATUS.RESERVED,
          changedBy: user.id,
          reason: `Accepted quotation ${chosenResponse._id}`,
        },
      },
    },
    { new: true }
  );

  if (!lockedReq) {
    throw new AppError(
      'Quotation acceptance conflicted with another concurrent acceptance or status change',
      409,
      ERROR_CODES.CONFLICT
    );
  }

  let reservation = null;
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
          emergencyRequestId: String(existingReq._id),
          supplierResponseId: String(chosenResponse._id),
          expiresInHours: payload.expiresInHours || Math.max(6, Math.ceil(existingReq.maxDeliveryHours * 2)),
          idempotencyKey: payload.idempotencyKey || `accept-${requestId}-${chosenResponse._id}`,
        },
        context
      );
      reservation = rsvResult.reservation;
      lockedReq.activeReservationId = reservation._id;
      await lockedReq.save();
    } catch (err) {
      // Roll back acceptance lock if stock reservation fails
      await EmergencyRequest.updateOne(
        { _id: requestId, acceptedResponseId: chosenResponse._id },
        {
          $set: {
            status: existingReq.status,
            acceptedResponseId: null,
            acceptedSupplierOrgId: null,
          },
          $push: {
            statusHistory: {
              from: EMERGENCY_STATUS.RESERVED,
              to: existingReq.status,
              changedBy: user.id,
              reason: `Rolled back acceptance because stock reservation failed: ${err.message}`,
            },
          },
        }
      );
      throw err;
    }
  }

  await Promise.all([
    SupplierResponse.updateOne({ _id: chosenResponse._id }, { $set: { status: 'ACCEPTED' } }),
    SupplierResponse.updateMany(
      { emergencyRequestId: requestId, _id: { $ne: chosenResponse._id }, status: 'SUBMITTED' },
      { $set: { status: 'REJECTED' } }
    ),
  ]);

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'EMERGENCY_QUOTATION_ACCEPTED',
    resourceType: 'EmergencyRequest',
    resourceId: lockedReq._id,
    metadata: {
      responseId: chosenResponse._id,
      reservationId: reservation?._id || null,
    },
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  emitDomainEvent(NOTIFICATION_TYPES.QUOTATION_ACCEPTED, {
    request: lockedReq.toObject(),
    reservation,
    targetOrgIds: [String(chosenResponse.supplierOrgId), String(existingReq.requesterOrgId)],
  });

  return {
    request: lockedReq.toObject(),
    reservation,
    idempotentReplay: false,
  };
}

export async function cancelEmergencyRequest(user, requestId, reason = 'Cancelled by requester', context = {}) {
  const emergencyReq = await EmergencyRequest.findById(requestId);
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
    const rsv = await Reservation.findById(emergencyReq.activeReservationId).lean();
    if (rsv && rsv.status === RESERVATION_STATUS.ACTIVE) {
      await cancelReservation(user, String(rsv._id), `Emergency request cancelled: ${reason}`, context);
    }
  }

  emergencyReq.status = EMERGENCY_STATUS.CANCELLED;
  emergencyReq.statusHistory.push({
    from: previousStatus,
    to: EMERGENCY_STATUS.CANCELLED,
    changedBy: user.id,
    reason,
  });
  await emergencyReq.save();

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'EMERGENCY_REQUEST_CANCELLED',
    resourceType: 'EmergencyRequest',
    resourceId: emergencyReq._id,
    metadata: { previousStatus, reason },
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  const targetOrgIds = [
    String(emergencyReq.requesterOrgId),
    ...(emergencyReq.acceptedSupplierOrgId ? [String(emergencyReq.acceptedSupplierOrgId)] : []),
  ];
  emitDomainEvent(NOTIFICATION_TYPES.REQUEST_STATUS_CHANGED, {
    request: emergencyReq.toObject(),
    targetOrgIds,
  });

  return emergencyReq.toObject();
}

export async function updateEmergencyRequestStatus(user, requestId, payload, context = {}) {
  const emergencyReq = await EmergencyRequest.findById(requestId);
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

  if (nextStatus === EMERGENCY_STATUS.DISPATCHED) {
    emergencyReq.dispatchDetails = {
      ...(emergencyReq.dispatchDetails?.toObject?.() || {}),
      ...(payload.dispatchDetails || {}),
      dispatchedAt: new Date(),
    };
  }

  if (nextStatus === EMERGENCY_STATUS.DELIVERED) {
    emergencyReq.dispatchDetails = {
      ...(emergencyReq.dispatchDetails?.toObject?.() || {}),
      ...(payload.dispatchDetails || {}),
      deliveredAt: new Date(),
    };

    if (emergencyReq.activeReservationId) {
      const rsv = await Reservation.findById(emergencyReq.activeReservationId).lean();
      if (rsv && rsv.status === RESERVATION_STATUS.ACTIVE) {
        await fulfillReservation(user, String(rsv._id), context);
      }
    }
  }

  emergencyReq.status = nextStatus;
  emergencyReq.statusHistory.push({
    from: previousStatus,
    to: nextStatus,
    changedBy: user.id,
    reason: payload.reason || `Transitioned to ${nextStatus}`,
  });
  await emergencyReq.save();

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'EMERGENCY_STATUS_UPDATED',
    resourceType: 'EmergencyRequest',
    resourceId: emergencyReq._id,
    metadata: { from: previousStatus, to: nextStatus },
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  const eventType =
    nextStatus === EMERGENCY_STATUS.DISPATCHED
      ? NOTIFICATION_TYPES.DISPATCH_UPDATED
      : NOTIFICATION_TYPES.REQUEST_STATUS_CHANGED;

  const targetOrgIds = [
    String(emergencyReq.requesterOrgId),
    ...(emergencyReq.acceptedSupplierOrgId ? [String(emergencyReq.acceptedSupplierOrgId)] : []),
  ];
  emitDomainEvent(eventType, {
    request: emergencyReq.toObject(),
    targetOrgIds,
  });

  return emergencyReq.toObject();
}
