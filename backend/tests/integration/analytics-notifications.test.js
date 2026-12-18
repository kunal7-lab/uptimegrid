import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { User } from '../../src/models/User.model.js';
import { Inventory } from '../../src/models/Inventory.model.js';
import { EmergencyRequest } from '../../src/models/EmergencyRequest.model.js';
import { SupplierResponse } from '../../src/models/SupplierResponse.model.js';
import { Notification } from '../../src/models/Notification.model.js';
import { signAccessToken } from '../../src/utils/jwt.js';
import { ROLES } from '../../src/constants/index.js';

describe('Analytics & Notifications APIs', () => {
  const app = createApp();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockAuth(role = ROLES.MAINTENANCE_ENGINEER, orgId = '507f1f77bcf86cd799439012') {
    const userId = '507f1f77bcf86cd799439011';
    vi.spyOn(User, 'findById').mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: userId,
        name: 'Maintenance Lead',
        email: 'lead@nagpur.in',
        role,
        organizationId: orgId,
        isActive: true,
      }),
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

  it('GET /api/analytics/overview queries database aggregations scoped to user organization', async () => {
    const orgId = '507f1f77bcf86cd799439012';
    const token = mockAuth(ROLES.MAINTENANCE_ENGINEER, orgId);

    const invAggSpy = vi.spyOn(Inventory, 'aggregate').mockResolvedValue([
      {
        totalInventoryRecords: 5,
        availablePartListings: 4,
        totalUnitsOnHand: 42,
        totalReservedUnits: 6,
        availableUnits: 36,
        lowStockCount: 1,
      },
    ]);
    vi.spyOn(EmergencyRequest, 'aggregate').mockResolvedValue([
      {
        totalRequests: 3,
        activeRequests: 1,
        fulfilledRequests: 2,
        cancelledRequests: 0,
        estimatedDowntimeAvoidedHours: 36,
        estimatedFinancialLossAvoided: 900000,
      },
    ]);
    vi.spyOn(SupplierResponse, 'aggregate').mockResolvedValue([
      { averageSupplierResponseMinutes: 14.5, totalResponses: 4 },
    ]);
    vi.spyOn(EmergencyRequest, 'find').mockReturnValue({
      select: () => ({
        sort: () => ({
          limit: () => ({
            lean: vi.fn().mockResolvedValue([]),
          }),
        }),
      }),
    });

    const res = await request(app)
      .get('/api/analytics/overview')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.data.scope).toBe('organization');
    expect(res.body.data.inventory.availableUnits).toBe(36);
    expect(res.body.data.emergencyRequests.fulfilledRequests).toBe(2);
    expect(res.body.data.downtimeEstimates.isEstimate).toBe(true);
    expect(invAggSpy).toHaveBeenCalledTimes(1);
    const matchStage = invAggSpy.mock.calls[0][0][0].$match;
    expect(String(matchStage.organizationId)).toBe(orgId);
  });

  it('PATCH /api/notifications/:id/read enforces organization ownership', async () => {
    const orgId = '507f1f77bcf86cd799439012';
    const token = mockAuth(ROLES.SUPPLIER, orgId);
    const notifId = '507f1f77bcf86cd799439777';

    const updateSpy = vi.spyOn(Notification, 'findOneAndUpdate').mockReturnValue({
      lean: vi.fn().mockResolvedValue(null),
    });

    const res = await request(app)
      .patch(`/api/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(404);
    expect(updateSpy).toHaveBeenCalledWith(
      { _id: notifId, recipientOrgId: orgId },
      expect.any(Object),
      { new: true }
    );
  });

  it('POST & DELETE /api/notifications/fcm-token manage device push tokens without requiring org', async () => {
    const userId = '507f1f77bcf86cd799439011';
    vi.spyOn(User, 'findById').mockImplementation((id) => {
      // Used both by authenticate middleware (.lean()) and registerUserFcmToken (.select('+fcmTokens'))
      const mockDoc = {
        _id: id,
        name: 'Operator',
        email: 'op@nagpur.in',
        role: ROLES.MAINTENANCE_ENGINEER,
        organizationId: null,
        isActive: true,
        fcmTokens: [],
        save: vi.fn().mockResolvedValue(true),
      };
      return {
        lean: vi.fn().mockResolvedValue(mockDoc),
        select: vi.fn().mockResolvedValue(mockDoc),
      };
    });
    const pullSpy = vi.spyOn(User, 'updateOne').mockResolvedValue({ modifiedCount: 1 });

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
    expect(pullSpy).toHaveBeenCalledTimes(1);
  });
});
