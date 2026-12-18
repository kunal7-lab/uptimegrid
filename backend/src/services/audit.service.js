import { prisma } from '../config/database.js';
import { logger, redactSensitive } from '../utils/logger.js';

export async function recordAuditLog({
  actorUserId = null,
  actorRole = null,
  organizationId = null,
  action,
  resourceType,
  resourceId = null,
  status = 'SUCCESS',
  metadata = {},
  ipAddress = null,
  requestId = null,
}) {
  try {
    await prisma.auditLog.create({
      data: {
        actorUserId: actorUserId || null,
        actorRole: actorRole || null,
        organizationId: organizationId || null,
        action,
        resourceType,
        resourceId: resourceId ? String(resourceId) : null,
        status,
        metadata: redactSensitive(metadata),
        ipAddress: ipAddress || null,
        requestId: requestId || null,
      },
    });
  } catch (err) {
    logger.warn('Failed to persist audit log', {
      action,
      resourceType,
      error: err?.message,
    });
  }
}
