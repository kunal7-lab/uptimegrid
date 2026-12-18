import { ERROR_CODES, ROLES } from '../constants/index.js';
import { SparePart } from '../models/SparePart.model.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta } from '../utils/apiResponse.js';
import {
  normalizeCategory,
  normalizeManufacturer,
  normalizePartNumber,
  parseTechnicalSpecsInput,
} from '../utils/partNormalizer.js';
import { recordAuditLog } from './audit.service.js';

export async function listSpareParts(query) {
  const { page = 1, limit = 20, q, partNumber, manufacturer, category, machineModel } = query;
  const filter = { isActive: true };

  if (partNumber) {
    filter.normalizedPartNumber = normalizePartNumber(partNumber);
  }
  if (manufacturer) {
    filter.normalizedManufacturer = normalizeManufacturer(manufacturer);
  }
  if (category) {
    filter.category = normalizeCategory(category);
  }
  if (machineModel) {
    filter.machineModels = new RegExp(
      machineModel.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
      'i'
    );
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

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    SparePart.find(filter).sort({ updatedAt: -1 }).skip(skip).limit(limit).lean(),
    SparePart.countDocuments(filter),
  ]);

  return {
    items,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function getSparePartById(id) {
  const part = await SparePart.findById(id).lean();
  if (!part || !part.isActive) {
    throw new AppError('Spare part not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return part;
}

export async function createSparePart(user, payload, context = {}) {
  const normalizedPartNumber = normalizePartNumber(payload.partNumber);
  const normalizedManufacturer = normalizeManufacturer(payload.manufacturer);

  const existing = await SparePart.findOne({
    normalizedPartNumber,
    normalizedManufacturer,
  }).lean();

  if (existing) {
    throw new AppError(
      'A spare part with this part number and manufacturer already exists',
      409,
      ERROR_CODES.CONFLICT
    );
  }

  const part = await SparePart.create({
    partName: payload.partName,
    partNumber: payload.partNumber,
    normalizedPartNumber,
    manufacturer: payload.manufacturer,
    normalizedManufacturer,
    category: normalizeCategory(payload.category),
    machineModels: payload.machineModels || [],
    technicalSpecs: parseTechnicalSpecsInput(payload.technicalSpecs),
    alternativePartNumbers: payload.alternativePartNumbers || [],
    unitOfMeasure: payload.unitOfMeasure || 'UNIT',
    description: payload.description,
    images: payload.images || [],
    organizationId: user.organizationId || null,
    createdBy: user.id,
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'SPARE_PART_CREATED',
    resourceType: 'SparePart',
    resourceId: part._id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return part.toObject();
}

export async function updateSparePart(user, id, payload, context = {}) {
  const part = await SparePart.findById(id);
  if (!part) {
    throw new AppError('Spare part not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const isAdmin = user.role === ROLES.ADMINISTRATOR;
  const isCreatorOrg =
    part.organizationId &&
    user.organizationId &&
    String(part.organizationId) === String(user.organizationId);

  if (!isAdmin && !isCreatorOrg && part.organizationId !== null) {
    throw new AppError(
      'You do not have permission to update this spare part definition',
      403,
      ERROR_CODES.FORBIDDEN
    );
  }

  const fields = [
    'partName',
    'partNumber',
    'manufacturer',
    'category',
    'machineModels',
    'alternativePartNumbers',
    'unitOfMeasure',
    'description',
    'images',
    'isActive',
  ];
  for (const field of fields) {
    if (payload[field] !== undefined) {
      part[field] = payload[field];
    }
  }
  if (payload.technicalSpecs !== undefined) {
    part.technicalSpecs = parseTechnicalSpecsInput(payload.technicalSpecs);
  }

  await part.save();

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'SPARE_PART_UPDATED',
    resourceType: 'SparePart',
    resourceId: part._id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return part.toObject();
}

export async function findOrCreateSparePart({
  partName,
  partNumber,
  manufacturer,
  category,
  machineModels = [],
  technicalSpecs = {},
  userId = null,
  organizationId = null,
}) {
  const normalizedPartNumber = normalizePartNumber(partNumber);
  const normalizedManufacturer = normalizeManufacturer(manufacturer);

  let part = await SparePart.findOne({
    normalizedPartNumber,
    normalizedManufacturer,
  });

  if (!part) {
    part = await SparePart.create({
      partName,
      partNumber,
      normalizedPartNumber,
      manufacturer,
      normalizedManufacturer,
      category: normalizeCategory(category),
      machineModels,
      technicalSpecs: parseTechnicalSpecsInput(technicalSpecs),
      organizationId,
      createdBy: userId,
    });
  }

  return part;
}
