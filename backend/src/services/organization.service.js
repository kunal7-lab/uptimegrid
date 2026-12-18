import crypto from 'node:crypto';
import { ERROR_CODES, ROLES, VERIFICATION_STATUS } from '../constants/index.js';
import { Organization } from '../models/Organization.model.js';
import { User } from '../models/User.model.js';
import { AppError } from '../utils/AppError.js';
import { recordAuditLog } from './audit.service.js';

function createUniqueSlug(name) {
  const base = String(name)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return `${base || 'org'}-${crypto.randomBytes(3).toString('hex')}`;
}

export async function createOrganizationForUser(user, payload, context = {}) {
  if (user.organizationId && user.role !== ROLES.ADMINISTRATOR) {
    throw new AppError(
      'User already belongs to an organization',
      409,
      ERROR_CODES.CONFLICT
    );
  }

  const org = await Organization.create({
    name: payload.name,
    slug: createUniqueSlug(payload.name),
    type: payload.type,
    industrySector: payload.industrySector || 'General Manufacturing',
    registrationNumber: payload.registrationNumber,
    contactEmail: payload.contactEmail.toLowerCase(),
    contactPhone: payload.contactPhone,
    address: payload.address,
    location: {
      type: 'Point',
      coordinates: [payload.coordinates.longitude, payload.coordinates.latitude],
    },
    verificationStatus: VERIFICATION_STATUS.UNVERIFIED,
    createdBy: user.id,
  });

  if (!user.organizationId) {
    await User.findByIdAndUpdate(user.id, { $set: { organizationId: org._id } });
  }

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: org._id,
    action: 'ORGANIZATION_CREATED',
    resourceType: 'Organization',
    resourceId: org._id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return org.toObject();
}

export async function getOrganizationForUser(user) {
  if (!user.organizationId) {
    throw new AppError('User is not linked to an organization', 404, ERROR_CODES.NOT_FOUND);
  }

  const org = await Organization.findById(user.organizationId).lean();
  if (!org) {
    throw new AppError('Organization not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return org;
}

export async function updateOrganizationForUser(user, payload, context = {}) {
  if (!user.organizationId) {
    throw new AppError('User is not linked to an organization', 404, ERROR_CODES.NOT_FOUND);
  }

  if (payload.verificationStatus !== undefined && user.role !== ROLES.ADMINISTRATOR) {
    throw new AppError(
      'Only administrators can modify organization verification status',
      403,
      ERROR_CODES.FORBIDDEN
    );
  }

  const org = await Organization.findById(user.organizationId);
  if (!org) {
    throw new AppError('Organization not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (payload.name !== undefined) org.name = payload.name;
  if (payload.type !== undefined) org.type = payload.type;
  if (payload.industrySector !== undefined) org.industrySector = payload.industrySector;
  if (payload.registrationNumber !== undefined) org.registrationNumber = payload.registrationNumber;
  if (payload.contactEmail !== undefined) org.contactEmail = payload.contactEmail.toLowerCase();
  if (payload.contactPhone !== undefined) org.contactPhone = payload.contactPhone;
  if (payload.address) {
    org.address = { ...org.address.toObject(), ...payload.address };
  }
  if (payload.coordinates) {
    org.location = {
      type: 'Point',
      coordinates: [payload.coordinates.longitude, payload.coordinates.latitude],
    };
  }
  if (payload.verificationStatus !== undefined && user.role === ROLES.ADMINISTRATOR) {
    org.verificationStatus = payload.verificationStatus;
  }

  await org.save();

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: org._id,
    action: 'ORGANIZATION_UPDATED',
    resourceType: 'Organization',
    resourceId: org._id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return org.toObject();
}
