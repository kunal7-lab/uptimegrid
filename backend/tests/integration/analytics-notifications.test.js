import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/database.js';
import { signAccessToken } from '../../src/utils/jwt.js';
import { EMERGENCY_STATUS, ROLES } from '../../src/constants/index.js';

describe('Analytics & Notifications APIs', () => {
  const app = createApp();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockAuth(role = ROLES.MAINTENANCE_ENGINEER, orgId = '507f1f77bcf86cd799439012') {
    const userId = '507f1f77bcf86cd799439011';
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      id: userId,
      name: 'Maintenance Lead',
      email: 'lead@nagpur.in',
      role,
      organizationId: orgId,
      isActive: true,
    });
    return signAccessToken({ userId, role, organizationId: orgId });
  }

  it('POST /api/analytics/downtime/calculate computes deterministic savings estimates', async () => {
    const token = mockAuth();
    const res = await request(app)
      .post('/api/analytics/downtime/calculate')
      .set('Authorization', `Bearer ${token}`)
      .send({
        hourlyDowntimeCost: 40000,
        baselineProcurementHours: 18,
        proposedProcurementHours: 3,
        elapsedDowntimeHours: 1.5,
      });

    expect(res.status).toBe(200);
    expect(res.body.data.isEstimate).toBe(true);
    expect(res.body.data.metrics.estimatedTimeSavedHours).toBe(15);
    expect(res.body.data.metrics.estimatedFinancialLossAvoided).toBe(600000);
    expect(res.body.data.metrics.currentEstimatedDowntimeCost).toBe(60000);
  });

  it('GET /api/analytics/overview queries organization-scoped Prisma records and computes stats', async () => {
    const orgId = '507f1f77bcf86cd799439012';
    const token = mockAuth(ROLES.MAINTENANCE_ENGINEER, orgId);

    const invFindSpy = vi.spyOn(prisma.inventory, 'findMany').mockResolvedValue([
      { quantity: 30, reservedQuantity: 6, lowStockThreshold: 2, isAvailable: true },
      { quantity: 12, reservedQuantity: 0, lowStockThreshold: 2, isAvailable: true },
    ]);

    vi.spyOn(prisma.emergencyRequest, 'findMany')
      .mockResolvedValueOnce([
        { status: EMERGENCY_STATUS.OPEN, downtimeCostPerHour: 10000, baselineProcurementHours: 24, proposedProcurementHours: 4 },
        { status: EMERGENCY_STATUS.DELIVERED, downtimeCostPerHour: 25000, baselineProcurementHours: 24, proposedProcurementHours: 4 },
        { status: EMERGENCY_STATUS.CLOSED, downtimeCostPerHour: 25000, baselineProcurementHours: 20, proposedProcurementHours: 4 },
      ])
      .mockResolvedValueOnce([]);

    const now = Date.now();
    vi.spyOn(prisma.supplierResponse, 'findMany').mockResolvedValue([
      {
        createdAt: new Date(now + 15 * 60000),
        emergencyRequest: { createdAt: new Date(now) },
      },
    ]);

    const res = await request(app)
      .get('/api/analytics/overview')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.scope).toBe('organization');
    expect(res.body.data.inventory.availableUnits).toBe(36);
    expect(res.body.data.emergencyRequests.fulfilledRequests).toBe(2);
    expect(res.body.data.emergencyRequests.averageSupplierResponseMinutes).toBe(15);
    expect(res.body.data.downtimeEstimates.isEstimate).toBe(true);
    expect(res.body.data.downtimeEstimates.estimatedDowntimeAvoidedHours).toBe(36);
    expect(res.body.data.downtimeEstimates.estimatedFinancialLossAvoided).toBe(900000);
    expect(invFindSpy.mock.calls[0][0].where.organizationId).toBe(orgId);
  });

  it('PATCH /api/notifications/:id/read enforces organization ownership', async () => {
    const orgId = '507f1f77bcf86cd799439012';
    const token = mockAuth(ROLES.SUPPLIER, orgId);
    const notifId = '507f1f77bcf86cd799439777';

    const findFirstSpy = vi.spyOn(prisma.notification, 'findFirst').mockResolvedValue(null);

    const res = await request(app)
      .patch(`/api/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
    expect(findFirstSpy).toHaveBeenCalledWith({
      where: { id: notifId, recipientOrgId: orgId },
    });
  });

  it('POST & DELETE /api/notifications/fcm-token manage device push tokens without requiring org', async () => {
    const userId = '507f1f77bcf86cd799439011';
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      id: userId,
      name: 'Operator',
      email: 'op@nagpur.in',
      role: ROLES.MAINTENANCE_ENGINEER,
      organizationId: null,
      isActive: true,
    });
    vi.spyOn(prisma.userFcmToken, 'upsert').mockResolvedValue({ id: 'tok-1' });
    vi.spyOn(prisma.userFcmToken, 'findMany').mockResolvedValue([{ id: 'tok-1' }]);
    const deleteSpy = vi.spyOn(prisma.userFcmToken, 'deleteMany').mockResolvedValue({ count: 1 });

    const token = signAccessToken({
      userId,
      role: ROLES.MAINTENANCE_ENGINEER,
      organizationId: null,
    });

    const postRes = await request(app)
      .post('/api/notifications/fcm-token')
      .set('Authorization', `Bearer ${token}`)
      .send({ token: 'fcm-web-device-token-1234567890', platform: 'web' });

    expect(postRes.status).toBe(200);
    expect(postRes.body.data.registered).toBe(true);
    expect(postRes.body.data.tokenCount).toBe(1);

    const delRes = await request(app)
      .delete('/api/notifications/fcm-token')
      .set('Authorization', `Bearer ${token}`)
      .send({ token: 'fcm-web-device-token-1234567890' });

    expect(delRes.status).toBe(200);
    expect(delRes.body.data.unregistered).toBe(true);
    expect(deleteSpy).toHaveBeenCalledTimes(1);
  });
});
