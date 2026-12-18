import { AuditLog } from '../models/AuditLog.model.js';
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
    await AuditLog.create({
      actorUserId,
      actorRole,
      organizationId,
      action,
      resourceType,
      resourceId: resourceId ? String(resourceId) : null,
      status,
      metadata: redactSensitive(metadata),
      ipAddress,
      requestId,
    });
  } catch (err) {
    logger.warn('Failed to persist audit log', {
      action,
      resourceType,
      error: err?.message,
    });
  }
}
