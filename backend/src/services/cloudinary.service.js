import { v2 as cloudinarySdk } from 'cloudinary';
import { prisma } from '../config/database.js';
import { env } from '../config/env.js';
import { ERROR_CODES, ROLES } from '../constants/index.js';
import { AppError } from '../utils/AppError.js';
import { validateImageUpload } from '../utils/imageValidator.js';
import { logger } from '../utils/logger.js';
import { recordAuditLog } from './audit.service.js';

const CATEGORY_UPLOAD_ROLES = Object.freeze({
  SPARE_PART: [
    ROLES.SUPPLIER,
    ROLES.WAREHOUSE_MANAGER,
    ROLES.MAINTENANCE_ENGINEER,
    ROLES.ADMINISTRATOR,
  ],
  SUPPLIER_PRODUCT: [ROLES.SUPPLIER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR],
  DAMAGED_MACHINERY: [ROLES.MAINTENANCE_ENGINEER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR],
  EMERGENCY_SOS: [ROLES.MAINTENANCE_ENGINEER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR],
});

export function parseCloudinaryUrl(rawUrl = env.CLOUDINARY_URL) {
  const val = String(rawUrl || '').trim();
  if (!val) return null;
  try {
    const parsed = new URL(val);
    if (parsed.protocol !== 'cloudinary:') return null;
    const cloudName = parsed.hostname;
    const apiKey = decodeURIComponent(parsed.username || '');
    const apiSecret = decodeURIComponent(parsed.password || '');
    if (!cloudName || !apiKey || !apiSecret) return null;
    if (/[<>]/.test(apiKey) || /[<>]/.test(apiSecret) || /your_api_secret/i.test(apiSecret)) {
      return null;
    }
    return {
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    };
  } catch {
    return null;
  }
}

export function isCloudinaryConfigured(rawUrl = env.CLOUDINARY_URL) {
  return Boolean(parseCloudinaryUrl(rawUrl));
}

export function sanitizeCloudinaryError(err) {
  return String(err?.message || 'Cloudinary operation failed')
    .replace(/(cloudinary:\/\/)([^:\s/@]+):([^@\s]+)@/gi, '$1***:***@');
}

function getConfiguredCloudinaryClient(deps = {}) {
  if (deps.cloudinaryClient) return deps.cloudinaryClient;
  const creds = parseCloudinaryUrl(deps.cloudinaryUrl ?? env.CLOUDINARY_URL);
  if (!creds) {
    throw new AppError(
      'Cloudinary media storage is not configured on the server',
      503,
      ERROR_CODES.SERVICE_UNAVAILABLE
    );
  }
  cloudinarySdk.config(creds);
  return cloudinarySdk;
}

export async function verifyCloudinaryConnection(deps = {}) {
  const client = getConfiguredCloudinaryClient(deps);
  const res = await client.api.ping();
  return {
    connected: res?.status === 'ok',
    status: res?.status || 'unknown',
  };
}

export function assertCategoryRolePermission(user, category) {
  const allowed = CATEGORY_UPLOAD_ROLES[category] || [];
  if (!allowed.includes(user.role)) {
    throw new AppError(
      `Role ${user.role} is not authorized to upload ${category} images`,
      403,
      ERROR_CODES.FORBIDDEN
    );
  }
}

export function assertAssetOwnership(user, publicId) {
  const id = String(publicId || '').trim();
  const segments = id.split('/');
  const hasValidStructure =
    segments.length === 4 &&
    segments[0] === 'uptimegrid' &&
    segments.every((seg) => Boolean(seg) && seg !== '.' && seg !== '..' && !seg.includes('\\'));

  if (!hasValidStructure) {
    throw new AppError('Invalid asset scope', 400, ERROR_CODES.BAD_REQUEST);
  }
  if (user.role === ROLES.ADMINISTRATOR) return;

  const orgId = user.organizationId ? String(user.organizationId).trim() : '';
  if (!orgId || segments[2] !== orgId) {
    throw new AppError(
      'You do not have permission to modify or delete another organization asset',
      403,
      ERROR_CODES.FORBIDDEN
    );
  }
}

async function resolveOwnedTargetDocument(user, targetType, targetId) {
  if (!targetType || !targetId) return null;
  const isAdmin = user.role === ROLES.ADMINISTRATOR;
  const orgId = user.organizationId ? String(user.organizationId) : null;

  if (targetType === 'emergency') {
    if (![ROLES.MAINTENANCE_ENGINEER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR].includes(user.role)) {
      throw new AppError('Role is not authorized to modify SOS photos', 403, ERROR_CODES.FORBIDDEN);
    }
    const doc = await prisma.emergencyRequest.findUnique({ where: { id: targetId } });
    if (!doc) throw new AppError('Emergency request not found', 404, ERROR_CODES.NOT_FOUND);
    if (!isAdmin && (!orgId || String(doc.requesterOrgId) !== orgId)) {
      throw new AppError('Only the requesting organization can modify SOS photos', 403, ERROR_CODES.FORBIDDEN);
    }
    return { targetType, doc };
  }

  if (targetType === 'inventory') {
    if (![ROLES.SUPPLIER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR].includes(user.role)) {
      throw new AppError('Role is not authorized to modify inventory photos', 403, ERROR_CODES.FORBIDDEN);
    }
    const doc = await prisma.inventory.findUnique({ where: { id: targetId } });
    if (!doc) throw new AppError('Inventory record not found', 404, ERROR_CODES.NOT_FOUND);
    if (!isAdmin && (!orgId || String(doc.organizationId) !== orgId)) {
      throw new AppError('You do not own this inventory record', 403, ERROR_CODES.FORBIDDEN);
    }
    return { targetType, doc };
  }

  if (targetType === 'part') {
    if (![ROLES.SUPPLIER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR].includes(user.role)) {
      throw new AppError('Role is not authorized to modify spare part images', 403, ERROR_CODES.FORBIDDEN);
    }
    const doc = await prisma.sparePart.findUnique({ where: { id: targetId } });
    if (!doc) throw new AppError('Spare part not found', 404, ERROR_CODES.NOT_FOUND);
    if (!isAdmin && (!doc.organizationId || !orgId || String(doc.organizationId) !== orgId)) {
      throw new AppError('You do not have permission to modify this spare part', 403, ERROR_CODES.FORBIDDEN);
    }
    return { targetType, doc };
  }

  if (targetType === 'supplier') {
    if (![ROLES.SUPPLIER, ROLES.ADMINISTRATOR].includes(user.role)) {
      throw new AppError('Role is not authorized to modify supplier profile photos', 403, ERROR_CODES.FORBIDDEN);
    }
    const doc = await prisma.supplierProfile.findUnique({ where: { id: targetId } });
    if (!doc) throw new AppError('Supplier profile not found', 404, ERROR_CODES.NOT_FOUND);
    if (!isAdmin && (!orgId || String(doc.organizationId) !== orgId)) {
      throw new AppError('You do not own this supplier profile', 403, ERROR_CODES.FORBIDDEN);
    }
    return { targetType, doc };
  }

  throw new AppError('Unsupported target resource type', 400, ERROR_CODES.BAD_REQUEST);
}

async function persistTargetImages({ targetType, doc }, nextImages) {
  if (targetType === 'emergency') {
    await prisma.emergencyRequest.update({ where: { id: doc.id }, data: { images: nextImages } });
  } else if (targetType === 'inventory') {
    await prisma.inventory.update({ where: { id: doc.id }, data: { images: nextImages } });
  } else if (targetType === 'part') {
    await prisma.sparePart.update({ where: { id: doc.id }, data: { images: nextImages } });
  } else if (targetType === 'supplier') {
    await prisma.supplierProfile.update({ where: { id: doc.id }, data: { images: nextImages } });
  }
}

function streamBufferToCloudinary(client, buffer, uploadOptions) {
  return new Promise((resolve, reject) => {
    const stream = client.uploader.upload_stream(uploadOptions, (err, result) => {
      if (err) return reject(err);
      return resolve(result);
    });
    stream.end(buffer);
  });
}

export async function uploadIndustrialImage(
  user,
  file,
  { category = 'SPARE_PART', caption, targetType, targetId, replacePublicId } = {},
  context = {},
  deps = {}
) {
  if (!user.organizationId && user.role !== ROLES.ADMINISTRATOR) {
    throw new AppError('Organization membership is required to upload media', 403, ERROR_CODES.FORBIDDEN);
  }

  assertCategoryRolePermission(user, category);
  if (replacePublicId) {
    assertAssetOwnership(user, replacePublicId);
  }

  const targetHandle = await resolveOwnedTargetDocument(user, targetType, targetId);
  const existingImages = Array.isArray(targetHandle?.doc?.images) ? targetHandle.doc.images : [];
  if (targetHandle && existingImages.length >= 5 && !replacePublicId) {
    throw new AppError('Maximum of 5 images allowed per record', 400, ERROR_CODES.BAD_REQUEST);
  }

  const validated = validateImageUpload(file);
  const client = getConfiguredCloudinaryClient(deps);

  const orgScope = user.organizationId ? String(user.organizationId) : 'admin';
  const categoryFolder = String(category).toLowerCase();
  const assetKey = validated.checksum.slice(0, 24);
  const publicId = `uptimegrid/${categoryFolder}/${orgScope}/${assetKey}`;

  let uploadResult;
  try {
    uploadResult = await streamBufferToCloudinary(client, file.buffer, {
      public_id: publicId,
      resource_type: 'image',
      overwrite: false,
      unique_filename: false,
      use_filename: false,
      // Free-plan automatic sizing & quality optimization without paid add-ons
      transformation: [
        {
          width: 1600,
          height: 1600,
          crop: 'limit',
          quality: 'auto:good',
          fetch_format: 'auto',
        },
      ],
      context: {
        category,
        orgId: orgScope,
      },
    });
  } catch (err) {
    const safeMsg = sanitizeCloudinaryError(err);
    logger.error('Cloudinary image upload failed', { reason: safeMsg, category, orgScope });
    throw new AppError(`Image upload failed: ${safeMsg}`, 502, ERROR_CODES.SERVICE_UNAVAILABLE);
  }

  const asset = {
    url: uploadResult.secure_url,
    publicId: uploadResult.public_id,
    category,
    caption: caption ? String(caption).trim().slice(0, 200) : undefined,
    checksum: validated.checksum,
    width: uploadResult.width,
    height: uploadResult.height,
    format: uploadResult.format || validated.format,
    bytes: uploadResult.bytes || validated.bytes,
    uploadedBy: user.id,
    uploadedAt: new Date(),
  };

  if (targetHandle) {
    const existingList = existingImages.filter(
      (img) => img.publicId !== replacePublicId && img.publicId !== asset.publicId
    );
    existingList.push(asset);
    await persistTargetImages(targetHandle, existingList.slice(-5));
  }

  if (replacePublicId && replacePublicId !== asset.publicId) {
    await client.uploader
      .destroy(replacePublicId, { resource_type: 'image', invalidate: true })
      .catch((err) => {
        logger.warn('Failed to destroy replaced Cloudinary asset', {
          publicId: replacePublicId,
          reason: sanitizeCloudinaryError(err),
        });
      });
  }

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId || null,
    action: replacePublicId ? 'MEDIA_IMAGE_REPLACED' : 'MEDIA_IMAGE_UPLOADED',
    resourceType: targetType || 'MediaAsset',
    resourceId: targetId || null,
    metadata: { category, publicId: asset.publicId, replaced: Boolean(replacePublicId) },
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return { image: asset };
}

export async function removeIndustrialImage(
  user,
  { publicId, targetType, targetId },
  context = {},
  deps = {}
) {
  if (!user.organizationId && user.role !== ROLES.ADMINISTRATOR) {
    throw new AppError('Organization membership is required', 403, ERROR_CODES.FORBIDDEN);
  }

  assertAssetOwnership(user, publicId);
  const targetHandle = await resolveOwnedTargetDocument(user, targetType, targetId);

  const client = getConfiguredCloudinaryClient(deps);
  let destroyRes;
  try {
    destroyRes = await client.uploader.destroy(publicId, {
      resource_type: 'image',
      invalidate: true,
    });
  } catch (err) {
    const safeMsg = sanitizeCloudinaryError(err);
    logger.error('Cloudinary image deletion failed', { publicId, reason: safeMsg });
    throw new AppError(`Image deletion failed: ${safeMsg}`, 502, ERROR_CODES.SERVICE_UNAVAILABLE);
  }

  if (targetHandle) {
    const currentImages = Array.isArray(targetHandle.doc.images) ? targetHandle.doc.images : [];
    await persistTargetImages(
      targetHandle,
      currentImages.filter((img) => img.publicId !== publicId)
    );
  }

  await recordAuditLog({
    actorUserId: user.id,
    actorRole: user.role,
    organizationId: user.organizationId || null,
    action: 'MEDIA_IMAGE_DELETED',
    resourceType: targetType || 'MediaAsset',
    resourceId: targetId || null,
    metadata: { publicId, result: destroyRes?.result || 'unknown' },
    ipAddress: context.ipAddress,
    requestId: context.requestId,
  });

  return {
    deleted: true,
    publicId,
    cloudinaryResult: destroyRes?.result || 'ok',
  };
}
