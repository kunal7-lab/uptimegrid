import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { User } from '../../src/models/User.model.js';
import { Inventory } from '../../src/models/Inventory.model.js';
import { Reservation } from '../../src/models/Reservation.model.js';
import { EmergencyRequest } from '../../src/models/EmergencyRequest.model.js';
import { SupplierResponse } from '../../src/models/SupplierResponse.model.js';
import { AuditLog } from '../../src/models/AuditLog.model.js';
import { signAccessToken } from '../../src/utils/jwt.js';
import { EMERGENCY_STATUS, ROLES } from '../../src/constants/index.js';

describe('Reservation Concurrency, Idempotency & Emergency Workflow Guards', () => {
  const app = createApp();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockAuth(userId, orgId, role = ROLES.MAINTENANCE_ENGINEER) {
    vi.spyOn(User, 'findById').mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: userId,
        name: 'Plant Engineer',
        email: 'eng@nagpur.in',
        role,
        organizationId: orgId,
        isActive: true,
      }),
    });
    return signAccessToken({ userId, role, organizationId: orgId });
  }

  it('prevents overselling under simultaneous reservation attempts', async () => {
    const invId = '507f1f77bcf86cd799439050';
    const supplierOrgId = '507f1f77bcf86cd799439099';
    const tokenA = mockAuth('507f1f77bcf86cd799439011', '507f1f77bcf86cd799439012');

    // Stateful atomic in-memory simulation of MongoDB single-doc write lock
    const inventoryState = {
      _id: invId,
      organizationId: supplierOrgId,
      quantity: 4,
      reservedQuantity: 0,
      unitPrice: 500,
      currency: 'INR',
      isActive: true,
      isAvailable: true,
    };

    vi.spyOn(Inventory, 'findOneAndUpdate').mockImplementation(async (filter, update) => {
      const requestedQty = update?.$inc?.reservedQuantity || 0;
      const available = inventoryState.quantity - inventoryState.reservedQuantity;
      if (
        String(filter._id) === invId &&
        inventoryState.isActive &&
        inventoryState.isAvailable &&
        available >= requestedQty
      ) {
        inventoryState.reservedQuantity += requestedQty;
        return { ...inventoryState };
      }
      return null;
    });
    vi.spyOn(Inventory, 'findById').mockReturnValue({
      lean: vi.fn().mockImplementation(async () => ({ ...inventoryState })),
    });
    vi.spyOn(Inventory, 'updateOne').mockResolvedValue({ modifiedCount: 1 });
    vi.spyOn(Reservation, 'findOne').mockReturnValue({ lean: vi.fn().mockResolvedValue(null) });
    vi.spyOn(Reservation, 'create').mockImplementation(async (docs) =>
      docs.map((d, i) => ({
        ...d,
        _id: `507f1f77bcf86cd79943920${i}`,
        toObject() {
          return { ...this };
        },
      }))
    );
    vi.spyOn(AuditLog, 'create').mockResolvedValue({});

    // Two concurrent factories request 3 units each from 4 available units
    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/reservations')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ inventoryId: invId, quantity: 3 }),
      request(app)
        .post('/api/reservations')
        .set('Authorization', `Bearer ${tokenA}`)
        .send({ inventoryId: invId, quantity: 3 }),
    ]);

    const statuses = [res1.status, res2.status].sort();
    expect(statuses).toEqual([201, 409]);
    expect(inventoryState.reservedQuantity).toBe(3);

    const failed = res1.status === 409 ? res1 : res2;
    expect(failed.body.error.code).toBe('INSUFFICIENT_STOCK');
  });

  it('returns existing reservation idempotently when Idempotency-Key repeats', async () => {
    const orgId = '507f1f77bcf86cd799439012';
    const token = mockAuth('507f1f77bcf86cd799439011', orgId);

    const existingRsv = {
      _id: '507f1f77bcf86cd799439300',
      reservationCode: 'RSV-20261218-ABC123',
      inventoryId: '507f1f77bcf86cd799439050',
      requesterOrgId: orgId,
      quantity: 2,
      status: 'ACTIVE',
    };

    const invSpy = vi.spyOn(Inventory, 'findOneAndUpdate');
    vi.spyOn(Reservation, 'findOne').mockReturnValue({
      lean: vi.fn().mockResolvedValue(existingRsv),
    });

    const res = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'req-key-001')
      .send({ inventoryId: '507f1f77bcf86cd799439050', quantity: 2 });

    expect(res.status).toBe(200);
    expect(res.body.meta.idempotentReplay).toBe(true);
    expect(res.body.data.reservation.reservationCode).toBe('RSV-20261218-ABC123');
    expect(invSpy).not.toHaveBeenCalled();
  });

  it('rejects duplicate quotation acceptance on an already RESERVED emergency request', async () => {
    const orgId = '507f1f77bcf86cd799439012';
    const token = mockAuth('507f1f77bcf86cd799439011', orgId);
    const reqId = '507f1f77bcf86cd799439400';

    vi.spyOn(EmergencyRequest, 'findById').mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: reqId,
        requesterOrgId: orgId,
        status: EMERGENCY_STATUS.RESERVED,
        acceptedResponseId: '507f1f77bcf86cd799439401',
      }),
    });

    const res = await request(app)
      .post(`/api/requests/${reqId}/accept`)
      .set('Authorization', `Bearer ${token}`)
      .send({ responseId: '507f1f77bcf86cd799439402' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATE_TRANSITION');
  });

  it('blocks supplier from submitting a quote to a CLOSED emergency request', async () => {
    const supplierOrgId = '507f1f77bcf86cd799439099';
    const token = mockAuth('507f1f77bcf86cd799439015', supplierOrgId, ROLES.SUPPLIER);
    const reqId = '507f1f77bcf86cd799439400';

    vi.spyOn(EmergencyRequest, 'findById').mockResolvedValue({
      _id: reqId,
      requesterOrgId: '507f1f77bcf86cd799439012',
      status: EMERGENCY_STATUS.CLOSED,
    });
    vi.spyOn(SupplierResponse, 'findOne').mockReturnValue({ lean: vi.fn().mockResolvedValue(null) });

    const res = await request(app)
      .post(`/api/requests/${reqId}/respond`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        quotedUnitPrice: 485,
        availableQuantity: 5,
        estimatedDispatchHours: 2,
      });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INVALID_STATE_TRANSITION');
  });
});
