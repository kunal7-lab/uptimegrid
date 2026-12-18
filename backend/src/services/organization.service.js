import crypto from 'node:crypto';
import { prisma, runInTransaction } from '../config/database.js';
import { ERROR_CODES, ROLES, VERIFICATION_STATUS } from '../constants/index.js';
import { AppError } from '../utils/AppError.js';
import { normalizeJsonObject, toOrganizationDto } from '../utils/prismaMappers.js';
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
    throw new AppError('User already belongs to an organization', 409, ERROR_CODES.CONFLICT);
  }

  const org = await runInTransaction(async (tx) => {
    const created = await tx.organization.create({
      data: {
        name: payload.name,
        slug: createUniqueSlug(payload.name),
        type: payload.type,
        industrySector: payload.industrySector || 'General Manufacturing',
        registrationNumber: payload.registrationNumber || null,
        contactEmail: payload.contactEmail.toLowerCase(),
        contactPhone: payload.contactPhone,
        address: payload.address,
        addressCity: payload.address?.city || '',
        addressIndustrialZone: payload.address?.industrialZone || null,
        longitude: Number(payload.coordinates.longitude),
        latitude: Number(payload.coordinates.latitude),
        verificationStatus: VERIFICATION_STATUS.UNVERIFIED,
        createdById: user.id,
      },
    });

    if (!user.organizationId) {
      await tx.user.update({
        where: { id: user.id },
        data: { organizationId: created.id },
      });
    }

    return created;
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: org.id,
    action: 'ORGANIZATION_CREATED',
    resourceType: 'Organization',
    resourceId: org.id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return toOrganizationDto(org);
}

export async function getOrganizationForUser(user) {
  if (!user.organizationId) {
    throw new AppError('User is not linked to an organization', 404, ERROR_CODES.NOT_FOUND);
  }

  const org = await prisma.organization.findUnique({ where: { id: user.organizationId } });
  if (!org) {
    throw new AppError('Organization not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return toOrganizationDto(org);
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

  const org = await prisma.organization.findUnique({ where: { id: user.organizationId } });
  if (!org) {
    throw new AppError('Organization not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const nextAddress = payload.address
    ? { ...normalizeJsonObject(org.address), ...payload.address }
    : normalizeJsonObject(org.address);

  const updated = await prisma.organization.update({
    where: { id: org.id },
    data: {
      ...(payload.name !== undefined ? { name: payload.name } : {}),
      ...(payload.type !== undefined ? { type: payload.type } : {}),
      ...(payload.industrySector !== undefined ? { industrySector: payload.industrySector } : {}),
      ...(payload.registrationNumber !== undefined
        ? { registrationNumber: payload.registrationNumber }
        : {}),
      ...(payload.contactEmail !== undefined
        ? { contactEmail: payload.contactEmail.toLowerCase() }
        : {}),
      ...(payload.contactPhone !== undefined ? { contactPhone: payload.contactPhone } : {}),
      ...(payload.address
        ? {
            address: nextAddress,
            addressCity: nextAddress.city || '',
            addressIndustrialZone: nextAddress.industrialZone || null,
          }
        : {}),
      ...(payload.coordinates
        ? {
            longitude: Number(payload.coordinates.longitude),
            latitude: Number(payload.coordinates.latitude),
          }
        : {}),
      ...(payload.verificationStatus !== undefined && user.role === ROLES.ADMINISTRATOR
        ? { verificationStatus: payload.verificationStatus }
        : {}),
    },
  });

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: updated.id,
    action: 'ORGANIZATION_UPDATED',
    resourceType: 'Organization',
    resourceId: updated.id,
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return toOrganizationDto(updated);
}
