import { prisma } from '../config/database.js';
import { ERROR_CODES, ROLES, VERIFICATION_STATUS } from '../constants/index.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta } from '../utils/apiResponse.js';
import { getBoundingBox, haversineDistanceKm } from '../utils/geo.js';
import { normalizeJsonObject, toSupplierDto } from '../utils/prismaMappers.js';
import { recordAuditLog } from './audit.service.js';

export async function listSuppliers(query) {
  const {
    page = 1,
    limit = 20,
    q,
    manufacturer,
    category,
    verificationStatus,
    city,
    industrialZone,
    lng,
    lat,
    radiusKm = 100,
  } = query;

  const hasGeo = Number.isFinite(lng) && Number.isFinite(lat);
  const where = { isActive: true };

  if (manufacturer) {
    where.supportedManufacturers = { has: manufacturer.trim().toUpperCase() };
  }
  if (category) {
    where.availableCategories = { has: category.trim().toUpperCase() };
  }
  if (verificationStatus) {
    where.verificationStatus = verificationStatus;
  }
  if (city) {
    where.addressCity = { startsWith: city.trim(), mode: 'insensitive' };
  }
  if (industrialZone) {
    where.addressIndustrialZone = { contains: industrialZone.trim(), mode: 'insensitive' };
  }
  if (q) {
    const term = q.trim();
    where.OR = [
      { displayName: { contains: term, mode: 'insensitive' } },
      { description: { contains: term, mode: 'insensitive' } },
      { addressCity: { contains: term, mode: 'insensitive' } },
      { addressIndustrialZone: { contains: term, mode: 'insensitive' } },
      { serviceAreas: { has: term } },
    ];
  }

  if (hasGeo) {
    const box = getBoundingBox([lng, lat], radiusKm);
    where.latitude = { gte: box.minLat, lte: box.maxLat };
    where.longitude = { gte: box.minLng, lte: box.maxLng };
  }

  const skip = (page - 1) * limit;

  if (hasGeo) {
    // Load bounded candidates in radius box and sort accurately by Haversine distance
    const allInBox = await prisma.supplierProfile.findMany({ where });
    const filtered = allInBox
      .map((s) => {
        const dto = toSupplierDto(s);
        const straightLineDistanceKm = haversineDistanceKm([lng, lat], dto.location?.coordinates);
        return {
          ...dto,
          straightLineDistanceKm,
          distanceNote: 'Straight-line Haversine distance; road travel distance may vary.',
        };
      })
      .filter((s) => s.straightLineDistanceKm === null || s.straightLineDistanceKm <= radiusKm)
      .sort((a, b) => (a.straightLineDistanceKm ?? Infinity) - (b.straightLineDistanceKm ?? Infinity));

    return {
      items: filtered.slice(skip, skip + limit),
      meta: buildPaginationMeta({ page, limit, total: filtered.length }),
    };
  }

  const [items, total] = await Promise.all([
    prisma.supplierProfile.findMany({
      where,
      orderBy: [{ verificationStatus: 'desc' }, { reliabilityScore: 'desc' }, { createdAt: 'desc' }],
      skip,
      take: limit,
    }),
    prisma.supplierProfile.count({ where }),
  ]);

  return {
    items: items.map(toSupplierDto),
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function getSupplierById(id) {
  const supplier = await prisma.supplierProfile.findUnique({
    where: { id },
    include: {
      organization: {
        select: {
          id: true,
          name: true,
          type: true,
          verificationStatus: true,
          address: true,
          longitude: true,
          latitude: true,
        },
      },
    },
  });

  if (!supplier || !supplier.isActive) {
    throw new AppError('Supplier profile not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return toSupplierDto(supplier);
}

export async function createSupplierProfile(user, payload, context = {}) {
  if (!user.organizationId) {
    throw new AppError(
      'You must belong to an organization before creating a supplier profile',
      403,
      ERROR_CODES.FORBIDDEN
    );
  }

  if (payload.verificationStatus !== undefined && user.role !== ROLES.ADMINISTRATOR) {
    throw new AppError(
      'Suppliers cannot assign their own verification status',
      403,
      ERROR_CODES.FORBIDDEN
    );
  }

  const existing = await prisma.supplierProfile.findUnique({
    where: { organizationId: user.organizationId },
  });
  if (existing) {
    throw new AppError(
      'A supplier profile already exists for this organization',
      409,
      ERROR_CODES.CONFLICT
    );
  }

  const verificationStatus =
    user.role === ROLES.ADMINISTRATOR && payload.verificationStatus
      ? payload.verificationStatus
      : VERIFICATION_STATUS.UNVERIFIED;

  const supplier = await prisma.supplierProfile.create({
    data: {
      organizationId: user.organizationId,
      displayName: payload.displayName,
      description: payload.description || null,
      contactName: payload.contactName,
      contactEmail: payload.contactEmail.toLowerCase(),
      contactPhone: payload.contactPhone,
      emergencyPhone: payload.emergencyPhone || null,
      address: payload.address,
      addressCity: payload.address?.city || '',
      addressIndustrialZone: payload.address?.industrialZone || null,
      longitude: Number(payload.coordinates.longitude),
      latitude: Number(payload.coordinates.latitude),
      operatingHours: payload.operatingHours || {
        weekdays: '08:00-20:00',
        saturday: '09:00-18:00',
        sunday: 'Emergency only',
        timezone: 'Asia/Kolkata',
        is24x7Emergency: false,
      },
      supportedManufacturers: [
        ...new Set((payload.supportedManufacturers || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean)),
      ],
      availableCategories: [
        ...new Set((payload.availableCategories || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean)),
      ],
      serviceAreas: [...new Set((payload.serviceAreas || []).map((v) => String(v).trim()).filter(Boolean))],
      maxDispatchRadiusKm: payload.maxDispatchRadiusKm ?? 150,
      averageDispatchHours: payload.averageDispatchHours ?? 3,
      images: payload.images || [],
      verificationStatus,
      verifiedAt: verificationStatus === VERIFICATION_STATUS.VERIFIED ? new Date() : null,
      verifiedById: verificationStatus === VERIFICATION_STATUS.VERIFIED ? user.id : null,
    },
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'SUPPLIER_PROFILE_CREATED',
    resourceType: 'SupplierProfile',
    resourceId: supplier.id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return toSupplierDto(supplier);
}

export async function updateSupplierProfile(user, supplierId, payload, context = {}) {
  const supplier = await prisma.supplierProfile.findUnique({ where: { id: supplierId } });
  if (!supplier) {
    throw new AppError('Supplier profile not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const isOwnerOrg =
    user.organizationId && String(supplier.organizationId) === String(user.organizationId);
  const isAdmin = user.role === ROLES.ADMINISTRATOR;

  if (!isOwnerOrg && !isAdmin) {
    throw new AppError(
      'You do not have permission to update this supplier profile',
      403,
      ERROR_CODES.FORBIDDEN
    );
  }

  if (payload.verificationStatus !== undefined && !isAdmin) {
    throw new AppError(
      'Only administrators can modify supplier verification status',
      403,
      ERROR_CODES.FORBIDDEN
    );
  }

  const nextAddress = payload.address
    ? { ...normalizeJsonObject(supplier.address), ...payload.address }
    : normalizeJsonObject(supplier.address);

  const data = {};
  const scalarFields = [
    'displayName',
    'description',
    'contactName',
    'contactPhone',
    'emergencyPhone',
    'operatingHours',
    'maxDispatchRadiusKm',
    'averageDispatchHours',
    'images',
    'isActive',
  ];
  for (const field of scalarFields) {
    if (payload[field] !== undefined) data[field] = payload[field];
  }
  if (payload.supportedManufacturers !== undefined) {
    data.supportedManufacturers = [
      ...new Set(payload.supportedManufacturers.map((v) => String(v).trim().toUpperCase()).filter(Boolean)),
    ];
  }
  if (payload.availableCategories !== undefined) {
    data.availableCategories = [
      ...new Set(payload.availableCategories.map((v) => String(v).trim().toUpperCase()).filter(Boolean)),
    ];
  }
  if (payload.serviceAreas !== undefined) {
    data.serviceAreas = [...new Set(payload.serviceAreas.map((v) => String(v).trim()).filter(Boolean))];
  }
  if (payload.contactEmail !== undefined) {
    data.contactEmail = payload.contactEmail.toLowerCase();
  }
  if (payload.address) {
    data.address = nextAddress;
    data.addressCity = nextAddress.city || '';
    data.addressIndustrialZone = nextAddress.industrialZone || null;
  }
  if (payload.coordinates) {
    data.longitude = Number(payload.coordinates.longitude);
    data.latitude = Number(payload.coordinates.latitude);
  }
  if (payload.verificationStatus !== undefined && isAdmin) {
    data.verificationStatus = payload.verificationStatus;
    if (payload.verificationStatus === VERIFICATION_STATUS.VERIFIED) {
      data.verifiedAt = new Date();
      data.verifiedById = user.id;
    }
  }

  const updated = await prisma.supplierProfile.update({
    where: { id: supplierId },
    data,
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'SUPPLIER_PROFILE_UPDATED',
    resourceType: 'SupplierProfile',
    resourceId: updated.id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return toSupplierDto(updated);
}
