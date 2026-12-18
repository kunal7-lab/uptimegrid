import { ERROR_CODES, ROLES, VERIFICATION_STATUS } from '../constants/index.js';
import { SupplierProfile } from '../models/SupplierProfile.model.js';
import { AppError } from '../utils/AppError.js';
import { buildPaginationMeta } from '../utils/apiResponse.js';
import { haversineDistanceKm } from '../utils/geo.js';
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

  const filter = { isActive: true };

  if (manufacturer) {
    filter.supportedManufacturers = manufacturer.trim().toUpperCase();
  }
  if (category) {
    filter.availableCategories = category.trim().toUpperCase();
  }
  if (verificationStatus) {
    filter.verificationStatus = verificationStatus;
  }
  if (city) {
    filter['address.city'] = new RegExp(`^${city.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'i');
  }
  if (industrialZone) {
    filter['address.industrialZone'] = new RegExp(
      industrialZone.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
      'i'
    );
  }
  if (q) {
    const safeRegex = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [
      { displayName: safeRegex },
      { description: safeRegex },
      { 'address.industrialZone': safeRegex },
      { 'address.city': safeRegex },
      { serviceAreas: safeRegex },
    ];
  }

  const hasGeo = Number.isFinite(lng) && Number.isFinite(lat);
  if (hasGeo) {
    filter.location = {
      $geoWithin: {
        $centerSphere: [[lng, lat], radiusKm / 6378.1],
      },
    };
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    SupplierProfile.find(filter)
      .sort({ verificationStatus: -1, reliabilityScore: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    SupplierProfile.countDocuments(filter),
  ]);

  const enriched = items.map((supplier) => {
    const straightLineDistanceKm = hasGeo
      ? haversineDistanceKm([lng, lat], supplier.location?.coordinates)
      : null;
    return {
      ...supplier,
      ...(hasGeo
        ? {
            straightLineDistanceKm,
            distanceNote: 'Straight-line Haversine distance; road travel distance may vary.',
          }
        : {}),
    };
  });

  if (hasGeo) {
    enriched.sort((a, b) => (a.straightLineDistanceKm ?? Infinity) - (b.straightLineDistanceKm ?? Infinity));
  }

  return {
    items: enriched,
    meta: buildPaginationMeta({ page, limit, total }),
  };
}

export async function getSupplierById(id) {
  const supplier = await SupplierProfile.findById(id)
    .populate('organizationId', 'name type verificationStatus address')
    .lean();

  if (!supplier || !supplier.isActive) {
    throw new AppError('Supplier profile not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return supplier;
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

  const existing = await SupplierProfile.findOne({ organizationId: user.organizationId }).lean();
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

  const supplier = await SupplierProfile.create({
    organizationId: user.organizationId,
    displayName: payload.displayName,
    description: payload.description,
    contactName: payload.contactName,
    contactEmail: payload.contactEmail.toLowerCase(),
    contactPhone: payload.contactPhone,
    emergencyPhone: payload.emergencyPhone,
    address: payload.address,
    location: {
      type: 'Point',
      coordinates: [payload.coordinates.longitude, payload.coordinates.latitude],
    },
    operatingHours: payload.operatingHours,
    supportedManufacturers: payload.supportedManufacturers,
    availableCategories: payload.availableCategories,
    serviceAreas: payload.serviceAreas,
    maxDispatchRadiusKm: payload.maxDispatchRadiusKm,
    averageDispatchHours: payload.averageDispatchHours,
    images: payload.images || [],
    verificationStatus,
    verifiedAt: verificationStatus === VERIFICATION_STATUS.VERIFIED ? new Date() : null,
    verifiedBy: verificationStatus === VERIFICATION_STATUS.VERIFIED ? user.id : null,
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId,
    action: 'SUPPLIER_PROFILE_CREATED',
    resourceType: 'SupplierProfile',
    resourceId: supplier._id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return supplier.toObject();
}

export async function updateSupplierProfile(user, supplierId, payload, context = {}) {
  const supplier = await SupplierProfile.findById(supplierId);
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

  const updatableFields = [
    'displayName',
    'description',
    'contactName',
    'contactPhone',
    'emergencyPhone',
    'operatingHours',
    'supportedManufacturers',
    'availableCategories',
    'serviceAreas',
    'maxDispatchRadiusKm',
    'averageDispatchHours',
    'images',
    'isActive',
  ];

  for (const field of updatableFields) {
    if (payload[field] !== undefined) {
      supplier[field] = payload[field];
    }
  }
  if (payload.contactEmail !== undefined) {
    supplier.contactEmail = payload.contactEmail.toLowerCase();
  }
  if (payload.address) {
    supplier.address = { ...supplier.address.toObject(), ...payload.address };
  }
  if (payload.coordinates) {
    supplier.location = {
      type: 'Point',
      coordinates: [payload.coordinates.longitude, payload.coordinates.latitude],
    };
  }
  if (payload.verificationStatus !== undefined && isAdmin) {
    supplier.verificationStatus = payload.verificationStatus;
    if (payload.verificationStatus === VERIFICATION_STATUS.VERIFIED) {
      supplier.verifiedAt = new Date();
      supplier.verifiedBy = user.id;
    }
  }

  await supplier.save();

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: supplier.organizationId,
    action: 'SUPPLIER_PROFILE_UPDATED',
    resourceType: 'SupplierProfile',
    resourceId: supplier._id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return supplier.toObject();
}
