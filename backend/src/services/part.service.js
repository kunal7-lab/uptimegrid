import { prisma } from '../config/database.js';
import { ERROR_CODES, ROLES } from '../constants/index.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta } from '../utils/apiResponse.js';
import {
  normalizeCategory,
  normalizeManufacturer,
  normalizePartNumber,
  parseTechnicalSpecsInput,
} from '../utils/partNormalizer.js';
import { toSparePartDto } from '../utils/prismaMappers.js';
import { recordAuditLog } from './audit.service.js';

export async function listSpareParts(query) {
  const { page = 1, limit = 20, q, partNumber, manufacturer, category, machineModel } = query;
  const where = { isActive: true };

  if (partNumber) {
    where.normalizedPartNumber = normalizePartNumber(partNumber);
  }
  if (manufacturer) {
    where.normalizedManufacturer = normalizeManufacturer(manufacturer);
  }
  if (category) {
    where.category = normalizeCategory(category);
  }
  if (machineModel) {
    where.machineModels = { has: machineModel.trim() };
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

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    prisma.sparePart.findMany({
      where,
      orderBy: { updatedAt: 'desc' },
      skip,
      take: limit,
    }),
    prisma.sparePart.count({ where }),
  ]);

  return {
    items: items.map(toSparePartDto),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function getSparePartById(id) {
  const part = await prisma.sparePart.findUnique({ where: { id } });
  if (!part || !part.isActive) {
    throw new AppError('Spare part not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return toSparePartDto(part);
}

export async function createSparePart(user, payload, context = {}) {
  const normalizedPartNumber = normalizePartNumber(payload.partNumber);
  const normalizedManufacturer = normalizeManufacturer(payload.manufacturer);

  const existing = await prisma.sparePart.findUnique({
    where: {
      normalizedPartNumber_normalizedManufacturer: {
        normalizedPartNumber,
        normalizedManufacturer,
      },
    },
  });

  if (existing) {
    throw new AppError(
      'A spare part with this part number and manufacturer already exists',
      409,
      ERROR_CODES.CONFLICT
    );
  }

  const part = await prisma.sparePart.create({
    data: {
      partName: payload.partName,
      partNumber: payload.partNumber,
      normalizedPartNumber,
      manufacturer: payload.manufacturer,
      normalizedManufacturer,
      category: normalizeCategory(payload.category),
      machineModels: [...new Set((payload.machineModels || []).map((v) => String(v).trim()).filter(Boolean))],
      technicalSpecs: parseTechnicalSpecsInput(payload.technicalSpecs),
      alternativePartNumbers: [
        ...new Set((payload.alternativePartNumbers || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean)),
      ],
      unitOfMeasure: payload.unitOfMeasure || 'UNIT',
      description: payload.description || null,
      images: payload.images || [],
      organizationId: user.organizationId || null,
      createdById: user.id || null,
    },
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'SPARE_PART_CREATED',
    resourceType: 'SparePart',
    resourceId: part.id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return toSparePartDto(part);
}

export async function updateSparePart(user, id, payload, context = {}) {
  const part = await prisma.sparePart.findUnique({ where: { id } });
  if (!part) {
    throw new AppError('Spare part not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const isAdmin = user.role === ROLES.ADMINISTRATOR;
  const isCreatorOrg =
    part.organizationId &&
    user.organizationId &&
    String(part.organizationId) === String(user.organizationId);

  if (!isAdmin && !isCreatorOrg) {
    throw new AppError(
      'You do not have permission to update this spare part definition',
      403,
      ERROR_CODES.FORBIDDEN
    );
  }

  const data = {};
  if (payload.partName !== undefined) data.partName = payload.partName;
  if (payload.partNumber !== undefined) {
    data.partNumber = payload.partNumber;
    data.normalizedPartNumber = normalizePartNumber(payload.partNumber);
  }
  if (payload.manufacturer !== undefined) {
    data.manufacturer = payload.manufacturer;
    data.normalizedManufacturer = normalizeManufacturer(payload.manufacturer);
  }
  if (payload.category !== undefined) data.category = normalizeCategory(payload.category);
  if (payload.machineModels !== undefined) {
    data.machineModels = [...new Set(payload.machineModels.map((v) => String(v).trim()).filter(Boolean))];
  }
  if (payload.alternativePartNumbers !== undefined) {
    data.alternativePartNumbers = [
      ...new Set(payload.alternativePartNumbers.map((v) => String(v).trim().toUpperCase()).filter(Boolean)),
    ];
  }
  if (payload.unitOfMeasure !== undefined) data.unitOfMeasure = payload.unitOfMeasure;
  if (payload.description !== undefined) data.description = payload.description;
  if (payload.images !== undefined) data.images = payload.images;
  if (payload.isActive !== undefined) data.isActive = payload.isActive;
  if (payload.technicalSpecs !== undefined) {
    data.technicalSpecs = parseTechnicalSpecsInput(payload.technicalSpecs);
  }

  const updated = await prisma.sparePart.update({
    where: { id },
    data,
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'SPARE_PART_UPDATED',
    resourceType: 'SparePart',
    resourceId: updated.id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return toSparePartDto(updated);
}

export async function findOrCreateSparePart({
  partName,
  partNumber,
  manufacturer,
  category,
  machineModels = [],
  technicalSpecs = {},
  images = [],
  userId = null,
  organizationId = null,
}) {
  const normalizedPartNumber = normalizePartNumber(partNumber);
  const normalizedManufacturer = normalizeManufacturer(manufacturer);

  const existing = await prisma.sparePart.findUnique({
    where: {
      normalizedPartNumber_normalizedManufacturer: {
        normalizedPartNumber,
        normalizedManufacturer,
      },
    },
  });
  if (existing) {
    return toSparePartDto(existing);
  }

  try {
    const created = await prisma.sparePart.create({
      data: {
        partName,
        partNumber,
        normalizedPartNumber,
        manufacturer,
        normalizedManufacturer,
        category: normalizeCategory(category),
        machineModels: [...new Set((machineModels || []).map((v) => String(v).trim()).filter(Boolean))],
        technicalSpecs: parseTechnicalSpecsInput(technicalSpecs),
        images: Array.isArray(images) ? images : [],
        organizationId: organizationId || null,
        createdById: userId || null,
      },
    });
    return toSparePartDto(created);
  } catch (err) {
    if (err?.code === 'P2002') {
      const winner = await prisma.sparePart.findUnique({
        where: {
          normalizedPartNumber_normalizedManufacturer: {
            normalizedPartNumber,
            normalizedManufacturer,
          },
        },
      });
      if (winner) return toSparePartDto(winner);
    }
    throw err;
  }
}
