import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/database.js';
import { signAccessToken } from '../../src/utils/jwt.js';
import { EMERGENCY_STATUS, ROLES } from '../../src/constants/index.js';

describe('Reservation Concurrency, Idempotency & Emergency Workflow Guards', () => {
  const app = createApp();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockAuth(userId, orgId, role = ROLES.MAINTENANCE_ENGINEER) {
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({
      id: userId,
      name: 'Plant Engineer',
      email: 'eng@nagpur.in',
      role,
      organizationId: orgId,
      isActive: true,
    });
    return signAccessToken({ userId, role, organizationId: orgId });
  }

  it('prevents overselling under simultaneous reservation attempts and rolls back failed transactions', async () => {
    const invId = '507f1f77bcf86cd799439050';
    const supplierOrgId = '507f1f77bcf86cd799439099';
    const tokenA = mockAuth('507f1f77bcf86cd799439011', '507f1f77bcf86cd799439012');

    // Stateful atomic simulation of PostgreSQL row-level lock & ACID rollback inside prisma.$transaction
    const inventoryState = {
      id: invId,
      organizationId: supplierOrgId,
      quantity: 4,
      reservedQuantity: 0,
      unitPrice: 500,
      currency: 'INR',
      isActive: true,
      isAvailable: true,
    };

    let rsvCounter = 0;
    vi.spyOn(prisma, '$transaction').mockImplementation(async (callback) => {
      const snapshot = { ...inventoryState };
      const tx = {
        $queryRaw: async (_strings, qty, _qty2, targetId) => {
          const requestedQty = Number(qty || 0);
          const available = inventoryState.quantity - inventoryState.reservedQuantity;
          if (
            String(targetId) === invId &&
            inventoryState.isActive &&
            inventoryState.isAvailable &&
            available >= requestedQty
          ) {
            inventoryState.reservedQuantity += requestedQty;
            inventoryState.isAvailable =
              inventoryState.quantity - inventoryState.reservedQuantity > 0;
            return [{ ...inventoryState }];
          }
          return [];
        },
        inventory: {
          findUnique: async () => ({ ...inventoryState }),
        },
        reservation: {
          create: async ({ data }) => ({
            ...data,
            id: `507f1f77bcf86cd79943920${rsvCounter++}`,
            createdAt: new Date(),
            updatedAt: new Date(),
          }),
          findUnique: async () => null,
        },
      };

      try {
        return await callback(tx);
      } catch (err) {
        Object.assign(inventoryState, snapshot);
        throw err;
      }
    });

    vi.spyOn(prisma.reservation, 'findUnique').mockResolvedValue(null);
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({});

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

  it('rolls back inventory reservation increment cleanly if reservation insert throws', async () => {
    const invId = '507f1f77bcf86cd799439051';
    const token = mockAuth('507f1f77bcf86cd799439011', '507f1f77bcf86cd799439012');

    const inventoryState = {
      id: invId,
      organizationId: '507f1f77bcf86cd799439099',
      quantity: 5,
      reservedQuantity: 0,
      unitPrice: 250,
      currency: 'INR',
      isActive: true,
      isAvailable: true,
    };

    vi.spyOn(prisma, '$transaction').mockImplementation(async (callback) => {
      const snapshot = { ...inventoryState };
      const tx = {
        $queryRaw: async (_strings, qty) => {
          inventoryState.reservedQuantity += Number(qty);
          return [{ ...inventoryState }];
        },
        reservation: {
          create: async () => {
            throw new Error('Simulated PostgreSQL constraint failure');
          },
        },
      };
      try {
        return await callback(tx);
      } catch (err) {
        Object.assign(inventoryState, snapshot);
        throw err;
      }
    });

    const res = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${token}`)
      .send({ inventoryId: invId, quantity: 2 });

    expect(res.status).toBe(500);
    expect(inventoryState.reservedQuantity).toBe(0);
  });

  it('returns existing reservation idempotently when Idempotency-Key repeats', async () => {
    const orgId = '507f1f77bcf86cd799439012';
    const token = mockAuth('507f1f77bcf86cd799439011', orgId);

    const existingRsv = {
      id: '507f1f77bcf86cd799439300',
      reservationCode: 'RSV-20261218-ABC123',
      inventoryId: '507f1f77bcf86cd799439050',
      requesterOrgId: orgId,
      quantity: 2,
      status: 'ACTIVE',
    };

    const txSpy = vi.spyOn(prisma, '$transaction');
    vi.spyOn(prisma.reservation, 'findUnique').mockResolvedValue(existingRsv);

    const res = await request(app)
      .post('/api/reservations')
      .set('Authorization', `Bearer ${token}`)
      .set('Idempotency-Key', 'req-key-001')
      .send({ inventoryId: '507f1f77bcf86cd799439050', quantity: 2 });

    expect(res.status).toBe(200);
    expect(res.body.meta.idempotentReplay).toBe(true);
    expect(res.body.data.reservation.reservationCode).toBe('RSV-20261218-ABC123');
    expect(txSpy).not.toHaveBeenCalled();
  });

  it('rejects duplicate quotation acceptance on an already RESERVED emergency request', async () => {
    const orgId = '507f1f77bcf86cd799439012';
    const token = mockAuth('507f1f77bcf86cd799439011', orgId);
    const reqId = '507f1f77bcf86cd799439400';

    vi.spyOn(prisma.emergencyRequest, 'findUnique').mockResolvedValue({
      id: reqId,
      requesterOrgId: orgId,
      status: EMERGENCY_STATUS.RESERVED,
      acceptedResponseId: '507f1f77bcf86cd799439401',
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

    vi.spyOn(prisma.emergencyRequest, 'findUnique').mockResolvedValue({
      id: reqId,
      requesterOrgId: '507f1f77bcf86cd799439012',
      status: EMERGENCY_STATUS.CLOSED,
    });
    vi.spyOn(prisma.supplierResponse, 'findUnique').mockResolvedValue(null);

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
