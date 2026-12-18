import {
  ERROR_CODES,
  INVENTORY_SOURCE_TYPES,
  NOTIFICATION_TYPES,
  ROLES,
} from '../constants/index.js';
import { emitDomainEvent } from './eventBus.js';
import { Inventory } from '../models/Inventory.model.js';
import { Organization } from '../models/Organization.model.js';
import { SparePart } from '../models/SparePart.model.js';
import { SupplierProfile } from '../models/SupplierProfile.model.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta } from '../utils/apiResponse.js';
import { haversineDistanceKm } from '../utils/geo.js';
import {
  normalizeCategory,
  normalizeManufacturer,
  normalizePartNumber,
  parseTechnicalSpecsInput,
} from '../utils/partNormalizer.js';
import { recordAuditLog } from './audit.service.js';
import { findOrCreateSparePart } from './part.service.js';
import { evaluateStockConfidence } from './stockConfidence.service.js';

export function enrichInventoryItem(doc, referenceCoords = null) {
  const item = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  const quantity = Number(item.quantity || 0);
  const reservedQuantity = Number(item.reservedQuantity || 0);
  const availableQuantity = Math.max(0, quantity - reservedQuantity);
  const isLowStock = availableQuantity <= (item.lowStockThreshold ?? 2);

  const straightLineDistanceKm = referenceCoords
    ? haversineDistanceKm(referenceCoords, item.warehouseLocation?.coordinates)
    : null;

  return {
    ...item,
    availableQuantity,
    isLowStock,
    stockConfidence: evaluateStockConfidence(item),
    ...(referenceCoords
      ? {
          straightLineDistanceKm,
          distanceNote: 'Straight-line Haversine distance; road travel distance may vary.',
        }
      : {}),
  };
}

export async function listInventory(query) {
  const {
    page = 1,
    limit = 20,
    q,
    partNumber,
    manufacturer,
    category,
    machineModel,
    condition,
    sourceType,
    organizationId,
    availableOnly,
    lowStockOnly,
    lng,
    lat,
    radiusKm = 150,
    sortBy = 'updatedAt',
    sortOrder = 'desc',
  } = query;

  const filter = { isActive: true };

  if (partNumber) filter.normalizedPartNumber = normalizePartNumber(partNumber);
  if (manufacturer) filter.normalizedManufacturer = normalizeManufacturer(manufacturer);
  if (category) filter.category = normalizeCategory(category);
  if (condition) filter.condition = condition;
  if (sourceType) filter.sourceType = sourceType;
  if (organizationId) filter.organizationId = organizationId;
  if (machineModel) {
    filter.machineModels = new RegExp(
      machineModel.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
      'i'
    );
  }
  if (availableOnly) {
    filter.isAvailable = true;
    filter.$expr = { $gt: ['$quantity', '$reservedQuantity'] };
  }
  if (lowStockOnly) {
    filter.$expr = {
      $lte: [{ $subtract: ['$quantity', '$reservedQuantity'] }, '$lowStockThreshold'],
    };
  }
  if (q) {
    const safeRegex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { partName: safeRegex },
      { partNumber: safeRegex },
      { manufacturer: safeRegex },
      { category: safeRegex },
      { machineModels: safeRegex },
    ];
  }

  const hasGeo = Number.isFinite(lng) && Number.isFinite(lat);
  if (hasGeo) {
    filter.warehouseLocation = {
      $geoWithin: {
        $centerSphere: [[lng, lat], radiusKm / 6378.1],
      },
    };
  }

  const skip = (page - 1) * limit;
  const sortDirection = sortOrder === 'asc' ? 1 : -1;

  const [rows, total] = await Promise.all([
    Inventory.find(filter)
      .populate('supplierId', 'displayName verificationStatus averageDispatchHours reliabilityScore address')
      .sort({ [sortBy]: sortDirection })
      .skip(skip)
      .limit(limit)
      .lean(),
    Inventory.countDocuments(filter),
  ]);

  const refCoords = hasGeo ? [lng, lat] : null;
  const items = rows.map((row) => enrichInventoryItem(row, refCoords));

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function createInventoryItem(user, payload, context = {}) {
  if (!user.organizationId) {
    throw new AppError('Organization membership is required to add inventory', 403, ERROR_CODES.FORBIDDEN);
  }

  const org = await Organization.findById(user.organizationId).lean();
  if (!org) {
    throw new AppError('Organization not found', 404, ERROR_CODES.NOT_FOUND);
  }

  let sparePart;
  if (payload.sparePartId) {
    sparePart = await SparePart.findById(payload.sparePartId);
    if (!sparePart) {
      throw new AppError('Referenced spare part not found', 404, ERROR_CODES.NOT_FOUND);
    }
  } else {
    if (!payload.partName || !payload.partNumber || !payload.manufacturer || !payload.category) {
      throw new AppError(
        'Provide either sparePartId or partName, partNumber, manufacturer, and category',
        400,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
    sparePart = await findOrCreateSparePart({
      partName: payload.partName,
      partNumber: payload.partNumber,
      manufacturer: payload.manufacturer,
      category: payload.category,
      machineModels: payload.machineModels,
      technicalSpecs: payload.technicalSpecs,
      userId: user.id,
      organizationId: user.organizationId,
    });
  }

  const supplierProfile = await SupplierProfile.findOne({ organizationId: user.organizationId }).lean();
  const coordinates = payload.coordinates
    ? [payload.coordinates.longitude, payload.coordinates.latitude]
    : supplierProfile?.location?.coordinates || org.location.coordinates;

  const isSharedResource = Boolean(payload.isSharedResource);
  const sourceType = isSharedResource
    ? INVENTORY_SOURCE_TYPES.SHARED_RESOURCE
    : INVENTORY_SOURCE_TYPES.SUPPLIER_STOCK;

  const existing = await Inventory.findOne({
    organizationId: user.organizationId,
    sparePartId: sparePart._id,
    condition: payload.condition,
    isSharedResource,
  }).lean();

  if (existing) {
    throw new AppError(
      'Inventory record for this spare part and condition already exists in your organization',
      409,
      ERROR_CODES.CONFLICT
    );
  }

  const item = await Inventory.create({
    organizationId: user.organizationId,
    supplierId: supplierProfile?._id || null,
    sparePartId: sparePart._id,
    sourceType,
    partName: sparePart.partName,
    partNumber: sparePart.partNumber,
    normalizedPartNumber: sparePart.normalizedPartNumber,
    manufacturer: sparePart.manufacturer,
    normalizedManufacturer: sparePart.normalizedManufacturer,
    category: sparePart.category,
    machineModels: payload.machineModels?.length ? payload.machineModels : sparePart.machineModels,
    technicalSpecs: Object.keys(payload.technicalSpecs || {}).length
      ? parseTechnicalSpecsInput(payload.technicalSpecs)
      : sparePart.technicalSpecs,
    quantity: payload.quantity,
    reservedQuantity: 0,
    lowStockThreshold: payload.lowStockThreshold ?? 2,
    unitPrice: payload.unitPrice,
    currency: payload.currency || 'INR',
    warehouseName: payload.warehouseName || `${org.name} Warehouse`,
    warehouseLocation: {
      type: 'Point',
      coordinates,
    },
    address: payload.address || {
      city: org.address?.city,
      state: org.address?.state,
      industrialZone: org.address?.industrialZone,
    },
    condition: payload.condition,
    isAvailable: payload.isAvailable && payload.quantity > 0,
    lastStockConfirmedAt: new Date(),
    stockConfirmationCount: 1,
    estimatedDispatchHours: payload.estimatedDispatchHours ?? supplierProfile?.averageDispatchHours ?? 3,
    isSharedResource,
    sharingConditions: payload.sharingConditions,
    images: payload.images || [],
    updatedBy: user.id,
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'INVENTORY_CREATED',
    resourceType: 'Inventory',
    resourceId: item._id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return enrichInventoryItem(item);
}

async function assertInventoryOwnership(user, inventoryId) {
  const item = await Inventory.findById(inventoryId);
  if (!item) {
    throw new AppError('Inventory record not found', 404, ERROR_CODES.NOT_FOUND);
  }
  const isOwner =
    user.organizationId && String(item.organizationId) === String(user.organizationId);
  const isAdmin = user.role === ROLES.ADMINISTRATOR;

  if (!isOwner && !isAdmin) {
    throw new AppError(
      'You do not have permission to modify this inventory record',
      403,
      ERROR_CODES.FORBIDDEN
    );
  }
  return item;
}

export async function updateInventoryItem(user, inventoryId, payload, context = {}) {
  const existing = await assertInventoryOwnership(user, inventoryId);

  if (payload.quantity !== undefined && payload.quantity < existing.reservedQuantity) {
    throw new AppError(
      `Quantity (${payload.quantity}) cannot be less than currently reserved quantity (${existing.reservedQuantity})`,
      409,
      ERROR_CODES.CONFLICT
    );
  }

  // Atomic quantity delta adjustment prevents lost updates under concurrent writes
  if (payload.quantityDelta !== undefined) {
    const filter = { _id: inventoryId };
    if (payload.quantityDelta < 0) {
      filter.$expr = {
        $gte: [{ $add: ['$quantity', payload.quantityDelta] }, '$reservedQuantity'],
      };
    }

    const updatedDelta = await Inventory.findOneAndUpdate(
      filter,
      {
        $inc: { quantity: payload.quantityDelta },
        $set: { updatedBy: user.id },
      },
      { new: true }
    );

    if (!updatedDelta) {
      throw new AppError(
        'Cannot decrement stock below reserved quantity',
        409,
        ERROR_CODES.INSUFFICIENT_STOCK
      );
    }
    return enrichInventoryItem(updatedDelta);
  }

  const setUpdates = { updatedBy: user.id };
  if (payload.quantity !== undefined) {
    setUpdates.quantity = payload.quantity;
    if (payload.quantity <= existing.reservedQuantity && payload.isAvailable === undefined) {
      setUpdates.isAvailable = false;
    }
  }
  if (payload.lowStockThreshold !== undefined) setUpdates.lowStockThreshold = payload.lowStockThreshold;
  if (payload.unitPrice !== undefined) setUpdates.unitPrice = payload.unitPrice;
  if (payload.warehouseName !== undefined) setUpdates.warehouseName = payload.warehouseName;
  if (payload.condition !== undefined) setUpdates.condition = payload.condition;
  if (payload.isAvailable !== undefined) setUpdates.isAvailable = payload.isAvailable;
  if (payload.estimatedDispatchHours !== undefined) {
    setUpdates.estimatedDispatchHours = payload.estimatedDispatchHours;
  }
  if (payload.machineModels !== undefined) setUpdates.machineModels = payload.machineModels;
  if (payload.technicalSpecs !== undefined) {
    setUpdates.technicalSpecs = parseTechnicalSpecsInput(payload.technicalSpecs);
  }
  if (payload.isSharedResource !== undefined) {
    setUpdates.isSharedResource = payload.isSharedResource;
    setUpdates.sourceType = payload.isSharedResource
      ? INVENTORY_SOURCE_TYPES.SHARED_RESOURCE
      : INVENTORY_SOURCE_TYPES.SUPPLIER_STOCK;
  }
  if (payload.sharingConditions !== undefined) {
    setUpdates.sharingConditions = payload.sharingConditions;
  }
  if (payload.images !== undefined) {
    setUpdates.images = payload.images;
  }
  if (payload.coordinates) {
    setUpdates.warehouseLocation = {
      type: 'Point',
      coordinates: [payload.coordinates.longitude, payload.coordinates.latitude],
    };
  }

  const filter = { _id: inventoryId };
  if (payload.quantity !== undefined) {
    filter.reservedQuantity = { $lte: payload.quantity };
  }

  const updated = await Inventory.findOneAndUpdate(
    filter,
    { $set: setUpdates },
    { new: true, runValidators: true }
  );

  if (!updated) {
    throw new AppError(
      'Stock update conflicted with concurrent reservation',
      409,
      ERROR_CODES.CONFLICT
    );
  }

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: existing.organizationId,
    action: 'INVENTORY_UPDATED',
    resourceType: 'Inventory',
    resourceId: inventoryId,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return enrichInventoryItem(updated);
}

export async function deactivateInventoryItem(user, inventoryId, context = {}) {
  const existing = await assertInventoryOwnership(user, inventoryId);

  if (existing.reservedQuantity > 0) {
    throw new AppError(
      'Cannot deactivate inventory with active reserved stock',
      409,
      ERROR_CODES.CONFLICT
    );
  }

  const updated = await Inventory.findByIdAndUpdate(
    inventoryId,
    { $set: { isActive: false, isAvailable: false, updatedBy: user.id } },
    { new: true }
  );

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: existing.organizationId,
    action: 'INVENTORY_DEACTIVATED',
    resourceType: 'Inventory',
    resourceId: inventoryId,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return enrichInventoryItem(updated);
}

export async function confirmInventoryStock(user, inventoryId, payload = {}, context = {}) {
  const existing = await assertInventoryOwnership(user, inventoryId);

  const setUpdates = {
    lastStockConfirmedAt: new Date(),
    updatedBy: user.id,
  };

  if (payload.confirmedQuantity !== undefined) {
    if (payload.confirmedQuantity < existing.reservedQuantity) {
      throw new AppError(
        `Confirmed quantity cannot be lower than reserved quantity (${existing.reservedQuantity})`,
        409,
        ERROR_CODES.CONFLICT
      );
    }
    setUpdates.quantity = payload.confirmedQuantity;
    setUpdates.isAvailable =
      payload.isAvailable !== undefined
        ? payload.isAvailable
        : payload.confirmedQuantity > existing.reservedQuantity;
  } else if (payload.isAvailable !== undefined) {
    setUpdates.isAvailable = payload.isAvailable;
  }

  if (payload.estimatedDispatchHours !== undefined) {
    setUpdates.estimatedDispatchHours = payload.estimatedDispatchHours;
  }

  const filter = { _id: inventoryId };
  if (payload.confirmedQuantity !== undefined) {
    filter.reservedQuantity = { $lte: payload.confirmedQuantity };
  }

  const updated = await Inventory.findOneAndUpdate(
    filter,
    {
      $set: setUpdates,
      $inc: { stockConfirmationCount: 1 },
    },
    { new: true }
  );

  if (!updated) {
    throw new AppError('Stock confirmation conflicted with active reservations', 409, ERROR_CODES.CONFLICT);
  }

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: existing.organizationId,
    action: 'INVENTORY_STOCK_CONFIRMED',
    resourceType: 'Inventory',
    resourceId: inventoryId,
    metadata: { quantity: updated.quantity, reservedQuantity: updated.reservedQuantity },
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  const enriched = enrichInventoryItem(updated);
  emitDomainEvent(NOTIFICATION_TYPES.STOCK_CONFIRMED, {
    inventory: enriched,
    targetOrgIds: [String(existing.organizationId)],
  });

  return enriched;
}
