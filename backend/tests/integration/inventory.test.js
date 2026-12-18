import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { User } from '../../src/models/User.model.js';
import { Inventory } from '../../src/models/Inventory.model.js';
import { signAccessToken } from '../../src/utils/jwt.js';
import { ROLES } from '../../src/constants/index.js';

describe('Inventory API & CSV upload safeguards', () => {
  const app = createApp();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockUser(role = ROLES.SUPPLIER, orgId = '507f1f77bcf86cd799439012') {
    const userId = '507f1f77bcf86cd799439011';
    vi.spyOn(User, 'findById').mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: userId,
        name: 'Warehouse Lead',
        email: 'lead@nagpur.in',
        role,
        organizationId: orgId,
        isActive: true,
      }),
    });
    return signAccessToken({ userId, role, organizationId: orgId });
  }

  it('rejects inventory updates that set quantity below reservedQuantity', async () => {
    const token = mockUser(ROLES.SUPPLIER, '507f1f77bcf86cd799439012');
    const invId = '507f1f77bcf86cd799439088';

    vi.spyOn(Inventory, 'findById').mockResolvedValue({
      _id: invId,
      organizationId: '507f1f77bcf86cd799439012',
      quantity: 10,
      reservedQuantity: 4,
    });

    const res = await request(app)
      .patch(`/api/inventory/${invId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ quantity: 3 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('prevents cross-organization inventory deletion', async () => {
    const token = mockUser(ROLES.SUPPLIER, '507f1f77bcf86cd799439012');
    const invId = '507f1f77bcf86cd799439088';

    vi.spyOn(Inventory, 'findById').mockResolvedValue({
      _id: invId,
      organizationId: '507f1f77bcf86cd799439099',
      reservedQuantity: 0,
    });

    const res = await request(app)
      .delete(`/api/inventory/${invId}`)
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('rejects non-CSV file uploads on POST /api/inventory/import', async () => {
    const token = mockUser(ROLES.SUPPLIER, '507f1f77bcf86cd799439012');

    const res = await request(app)
      .post('/api/inventory/import')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('{"bad":true}'), {
        filename: 'payload.json',
        contentType: 'application/json',
      });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });

  it('rejects CSV import when required columns are missing', async () => {
    const token = mockUser(ROLES.WAREHOUSE_MANAGER, '507f1f77bcf86cd799439012');

    const res = await request(app)
      .post('/api/inventory/import')
      .set('Authorization', `Bearer ${token}`)
      .attach('file', Buffer.from('part_name,quantity\nBearing,5'), {
        filename: 'missing-cols.csv',
        contentType: 'text/csv',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});
