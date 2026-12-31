import { prisma, runInTransaction } from '../config/database.js';
import {
  ERROR_CODES,
  INVENTORY_SOURCE_TYPES,
  ROLES,
} from '../constants/index.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta } from '../utils/apiResponse.js';
import { getBoundingBox, haversineDistanceKm } from '../utils/geo.js';
import {
  normalizeCategory,
  normalizeManufacturer,
  normalizePartNumber,
  parseTechnicalSpecsInput,
} from '../utils/partNormalizer.js';
import { toInventoryDto } from '../utils/prismaMappers.js';
import { recordAuditLog } from './audit.service.js';
import { findOrCreateSparePart } from './part.service.js';
import { evaluateStockConfidence } from './stockConfidence.service.js';

export function enrichInventoryItem(doc, referenceCoords = null) {
  const item = doc && typeof doc === 'object' ? { ...doc } : {};
  const dto = item.warehouseLocation ? item : toInventoryDto(item);
  const quantity = Number(dto.quantity || 0);
  const reservedQuantity = Number(dto.reservedQuantity || 0);
  const availableQuantity = Math.max(0, quantity - reservedQuantity);
  const isLowStock = availableQuantity <= (dto.lowStockThreshold ?? 2);

  const straightLineDistanceKm = referenceCoords
    ? haversineDistanceKm(referenceCoords, dto.warehouseLocation?.coordinates)
    : null;

  return {
    ...dto,
    availableQuantity,
    isLowStock,
    stockConfidence: evaluateStockConfidence(dto),
    ...(referenceCoords
      ? {
          straightLineDistanceKm,
          distanceNote: 'Straight-line Haversine distance; road travel distance may vary.',
        }
      : {}),
  };
}

const ALLOWED_INVENTORY_SORTS = new Set([
  'updatedAt',
  'createdAt',
  'unitPrice',
  'quantity',
  'estimatedDispatchHours',
  'lastStockConfirmedAt',
]);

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

  const where = { isActive: true };

  if (partNumber) where.normalizedPartNumber = normalizePartNumber(partNumber);
  if (manufacturer) where.normalizedManufacturer = normalizeManufacturer(manufacturer);
  if (category) where.category = normalizeCategory(category);
  if (condition) where.condition = condition;
  if (sourceType) where.sourceType = sourceType;
  if (organizationId) where.organizationId = organizationId;
  if (machineModel) {
    where.machineModels = { has: machineModel.trim() };
  }
  if (availableOnly) {
    where.isAvailable = true;
  }
  if (q) {
    const term = q.trim();
    where.OR = [
      { partName: { contains: term, mode: 'insensitive' } },
      { partNumber: { contains: term, mode: 'insensitive' } },
      { manufacturer: { contains: term, mode: 'insensitive' } },
      { category: { contains: term, mode: 'insensitive' } },
      { machineModels: { has: term } },
    ];
  }

  const hasGeo = Number.isFinite(lng) && Number.isFinite(lat);
  if (hasGeo) {
    const box = getBoundingBox([lng, lat], radiusKm);
    if (box) {
      where.latitude = { gte: box.minLat, lte: box.maxLat };
      where.longitude = { gte: box.minLng, lte: box.maxLng };
    }
  }

  const sortField = ALLOWED_INVENTORY_SORTS.has(sortBy) ? sortBy : 'updatedAt';
  const direction = sortOrder === 'asc' ? 'asc' : 'desc';
  const skip = (page - 1) * limit;
  const refCoords = hasGeo ? [lng, lat] : null;

  // Computed column filters (availableOnly, lowStockOnly, Haversine radius) are applied cleanly
  if (availableOnly || lowStockOnly || hasGeo) {
    const rows = await prisma.inventory.findMany({
      where,
      include: {
        sparePart: {
          select: {
            id: true,
            images: true,
          },
        },
        supplier: {
          select: {
            id: true,
            displayName: true,
            verificationStatus: true,
            averageDispatchHours: true,
            reliabilityScore: true,
            address: true,
            longitude: true,
            latitude: true,
          },
        },
      },
      orderBy: { [sortField]: direction },
    });

    const filtered = rows
      .map((r) => enrichInventoryItem(r, refCoords))
      .filter((item) => {
        if (availableOnly && !(item.isAvailable && item.availableQuantity > 0)) return false;
        if (lowStockOnly && !item.isLowStock) return false;
        if (hasGeo && item.straightLineDistanceKm !== null && item.straightLineDistanceKm > radiusKm) {
          return false;
        }
        return true;
      });

    return {
      items: filtered.slice(skip, skip + limit),
      meta: buildPaginationMeta({ page, limit, total: filtered.length }),
    };
  }

  const [rows, total] = await Promise.all([
    prisma.inventory.findMany({
      where,
      include: {
        sparePart: {
          select: {
            id: true,
            images: true,
          },
        },
        supplier: {
          select: {
            id: true,
            displayName: true,
            verificationStatus: true,
            averageDispatchHours: true,
            reliabilityScore: true,
            address: true,
            longitude: true,
            latitude: true,
          },
        },
      },
      orderBy: { [sortField]: direction },
      skip,
      take: limit,
    }),
    prisma.inventory.count({ where }),
  ]);

  return {
    items: rows.map((row) => enrichInventoryItem(row, refCoords)),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function createInventoryItem(user, payload, context = {}) {
  if (!user.organizationId) {
    throw new AppError('Organization membership is required to add inventory', 403, ERROR_CODES.FORBIDDEN);
  }

  const [org, supplierProfile] = await Promise.all([
    prisma.organization.findUnique({ where: { id: user.organizationId } }),
    prisma.supplierProfile.findUnique({ where: { organizationId: user.organizationId } }),
  ]);

  if (!org) {
    throw new AppError('Organization not found', 404, ERROR_CODES.NOT_FOUND);
  }

  let sparePart;
  if (payload.sparePartId) {
    sparePart = await prisma.sparePart.findUnique({ where: { id: payload.sparePartId } });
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
      images: payload.images || [],
      userId: user.id,
      organizationId: user.organizationId,
    });
  }

  const longitude = payload.coordinates
    ? Number(payload.coordinates.longitude)
    : Number(supplierProfile?.longitude ?? org.longitude);
  const latitude = payload.coordinates
    ? Number(payload.coordinates.latitude)
    : Number(supplierProfile?.latitude ?? org.latitude);

  const isSharedResource = Boolean(payload.isSharedResource);
  const sourceType = isSharedResource
    ? INVENTORY_SOURCE_TYPES.SHARED_RESOURCE
    : INVENTORY_SOURCE_TYPES.SUPPLIER_STOCK;

  const existing = await prisma.inventory.findUnique({
    where: {
      organizationId_sparePartId_condition_isSharedResource: {
        organizationId: user.organizationId,
        sparePartId: sparePart.id,
        condition: payload.condition,
        isSharedResource,
      },
    },
  });

  if (existing) {
    throw new AppError(
      'Inventory record for this spare part and condition already exists in your organization',
      409,
      ERROR_CODES.CONFLICT
    );
  }

  const item = await prisma.inventory.create({
    data: {
      organizationId: user.organizationId,
      supplierId: supplierProfile?.id || null,
      sparePartId: sparePart.id,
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
      longitude,
      latitude,
      address: payload.address || {
        city: org.address?.city,
        state: org.address?.state,
        industrialZone: org.address?.industrialZone,
      },
      condition: payload.condition,
      isAvailable: (payload.isAvailable ?? true) && payload.quantity > 0,
      lastStockConfirmedAt: new Date(),
      stockConfirmationCount: 1,
      estimatedDispatchHours: payload.estimatedDispatchHours ?? supplierProfile?.averageDispatchHours ?? 3,
      isSharedResource,
      sharingConditions: payload.sharingConditions || null,
      images: payload.images || [],
      updatedById: user.id,
    },
    include: {
      sparePart: {
        select: {
          id: true,
          images: true,
        },
      },
    },
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'INVENTORY_CREATED',
    resourceType: 'Inventory',
    resourceId: item.id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return enrichInventoryItem(item);
}

async function assertInventoryOwnership(user, inventoryId) {
  const item = await prisma.inventory.findUnique({ where: { id: inventoryId } });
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

  // Atomic SQL quantity delta update prevents lost updates and reserved stock underflow
  if (payload.quantityDelta !== undefined) {
    const delta = Number(payload.quantityDelta);
    const updatedRow = await runInTransaction(async (tx) => {
      const rows = await tx.$queryRaw`
        UPDATE "Inventory"
        SET "quantity" = "quantity" + ${delta},
            "updatedById" = ${user.id},
            "updatedAt" = NOW()
        WHERE "id" = ${inventoryId}
          AND ("quantity" + ${delta}) >= "reservedQuantity"
          AND ("quantity" + ${delta}) >= 0
        RETURNING *
      `;
      return rows[0] || null;
    });

    if (!updatedRow) {
      throw new AppError(
        'Cannot decrement stock below reserved quantity',
        409,
        ERROR_CODES.INSUFFICIENT_STOCK
      );
    }
    return enrichInventoryItem(updatedRow);
  }

  const data = { updatedById: user.id };
  if (payload.quantity !== undefined) {
    data.quantity = payload.quantity;
    if (payload.quantity <= existing.reservedQuantity && payload.isAvailable === undefined) {
      data.isAvailable = false;
    }
  }
  if (payload.lowStockThreshold !== undefined) data.lowStockThreshold = payload.lowStockThreshold;
  if (payload.unitPrice !== undefined) data.unitPrice = payload.unitPrice;
  if (payload.warehouseName !== undefined) data.warehouseName = payload.warehouseName;
  if (payload.condition !== undefined) data.condition = payload.condition;
  if (payload.isAvailable !== undefined) data.isAvailable = payload.isAvailable;
  if (payload.estimatedDispatchHours !== undefined) {
    data.estimatedDispatchHours = payload.estimatedDispatchHours;
  }
  if (payload.machineModels !== undefined) data.machineModels = payload.machineModels;
  if (payload.technicalSpecs !== undefined) {
    data.technicalSpecs = parseTechnicalSpecsInput(payload.technicalSpecs);
  }
  if (payload.isSharedResource !== undefined) {
    data.isSharedResource = payload.isSharedResource;
    data.sourceType = payload.isSharedResource
      ? INVENTORY_SOURCE_TYPES.SHARED_RESOURCE
      : INVENTORY_SOURCE_TYPES.SUPPLIER_STOCK;
  }
  if (payload.sharingConditions !== undefined) {
    data.sharingConditions = payload.sharingConditions;
  }
  if (payload.images !== undefined) {
    data.images = payload.images;
  }
  if (payload.coordinates) {
    data.longitude = Number(payload.coordinates.longitude);
    data.latitude = Number(payload.coordinates.latitude);
  }

  const updated = await runInTransaction(async (tx) => {
    const resCount = await tx.inventory.updateMany({
      where: {
        id: inventoryId,
        ...(payload.quantity !== undefined ? { reservedQuantity: { lte: payload.quantity } } : {}),
      },
      data,
    });
    if (resCount.count === 0) return null;
    return tx.inventory.findUnique({
      where: { id: inventoryId },
      include: {
        sparePart: {
          select: {
            id: true,
            images: true,
          },
        },
      },
    });
  });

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

  const updated = await prisma.inventory.update({
    where: { id: inventoryId },
    data: { isActive: false, isAvailable: false, updatedById: user.id },
  });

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

  const data = {
    lastStockConfirmedAt: new Date(),
    updatedById: user.id,
    stockConfirmationCount: { increment: 1 },
  };

  if (payload.confirmedQuantity !== undefined) {
    if (payload.confirmedQuantity < existing.reservedQuantity) {
      throw new AppError(
        `Confirmed quantity cannot be lower than reserved quantity (${existing.reservedQuantity})`,
        409,
        ERROR_CODES.CONFLICT
      );
    }
    data.quantity = payload.confirmedQuantity;
    data.isAvailable =
      payload.isAvailable !== undefined
        ? payload.isAvailable
        : payload.confirmedQuantity > existing.reservedQuantity;
  } else if (payload.isAvailable !== undefined) {
    data.isAvailable = payload.isAvailable;
  }

  if (payload.estimatedDispatchHours !== undefined) {
    data.estimatedDispatchHours = payload.estimatedDispatchHours;
  }

  const updated = await runInTransaction(async (tx) => {
    const res = await tx.inventory.updateMany({
      where: {
        id: inventoryId,
        ...(payload.confirmedQuantity !== undefined
          ? { reservedQuantity: { lte: payload.confirmedQuantity } }
          : {}),
      },
      data,
    });
    if (res.count === 0) return null;
    return tx.inventory.findUnique({
      where: { id: inventoryId },
      include: {
        sparePart: {
          select: {
            id: true,
            images: true,
          },
        },
      },
    });
  });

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

  return enrichInventoryItem(updated);
}
