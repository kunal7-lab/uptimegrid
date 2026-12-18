import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { User } from '../../src/models/User.model.js';
import { RefreshSession } from '../../src/models/RefreshSession.model.js';
import { SupplierProfile } from '../../src/models/SupplierProfile.model.js';
import { AuditLog } from '../../src/models/AuditLog.model.js';
import { signAccessToken, signRefreshToken } from '../../src/utils/jwt.js';
import { ROLES } from '../../src/constants/index.js';

describe('Authentication, RBAC & Ownership Enforcement', () => {
  const app = createApp();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects public registration attempting to self-assign ADMINISTRATOR role', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Rogue Admin',
      email: 'rogue@nagpur-plant.in',
      password: 'Password123!',
      role: ROLES.ADMINISTRATOR,
    });

    expect(res.status).toBe(403);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('validates registration input and returns structured 400 errors', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'A',
      email: 'not-an-email',
      password: '123',
    });

    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });

  it('rejects unauthenticated access to GET /api/auth/me', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects refresh tokens presented as Bearer access tokens', async () => {
    const refresh = signRefreshToken({
      userId: '507f1f77bcf86cd799439011',
      familyId: 'fam-xyz',
    });
    const res = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${refresh}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('blocks MAINTENANCE_ENGINEER from creating a supplier profile (403)', async () => {
    const userId = '507f1f77bcf86cd799439011';
    const orgId = '507f1f77bcf86cd799439012';
    vi.spyOn(User, 'findById').mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: userId,
        name: 'Engineer One',
        email: 'eng@nagpur.in',
        role: ROLES.MAINTENANCE_ENGINEER,
        organizationId: orgId,
        isActive: true,
      }),
    });

    const token = signAccessToken({ userId, role: ROLES.MAINTENANCE_ENGINEER, organizationId: orgId });
    const res = await request(app)
      .post('/api/suppliers')
      .set('Authorization', `Bearer ${token}`)
      .send({
        displayName: 'Test Supplier',
        contactName: 'Contact',
        contactEmail: 'sup@nagpur.in',
        contactPhone: '9876543210',
        address: { line1: 'Plot 5', city: 'Nagpur', state: 'Maharashtra' },
        coordinates: { longitude: 79.0882, latitude: 21.1458 },
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('blocks suppliers from assigning themselves VERIFIED status', async () => {
    const userId = '507f1f77bcf86cd799439011';
    const orgId = '507f1f77bcf86cd799439012';
    vi.spyOn(User, 'findById').mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: userId,
        name: 'Supplier Rep',
        email: 'rep@supplier.in',
        role: ROLES.SUPPLIER,
        organizationId: orgId,
        isActive: true,
      }),
    });

    const token = signAccessToken({ userId, role: ROLES.SUPPLIER, organizationId: orgId });
    const res = await request(app)
      .post('/api/suppliers')
      .set('Authorization', `Bearer ${token}`)
      .send({
        displayName: 'Apex Bearings MIDC',
        contactName: 'Contact',
        contactEmail: 'sup@nagpur.in',
        contactPhone: '9876543210',
        address: { line1: 'Plot 5', city: 'Nagpur', state: 'Maharashtra' },
        coordinates: { longitude: 79.0882, latitude: 21.1458 },
        verificationStatus: 'VERIFIED',
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('blocks cross-organization modification of another supplier profile (IDOR protection)', async () => {
    const userId = '507f1f77bcf86cd799439011';
    const orgA = '507f1f77bcf86cd799439012';
    const orgB = '507f1f77bcf86cd799439099';
    const supplierId = '507f1f77bcf86cd799439055';

    vi.spyOn(User, 'findById').mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: userId,
        name: 'Supplier A',
        email: 'a@supplier.in',
        role: ROLES.SUPPLIER,
        organizationId: orgA,
        isActive: true,
      }),
    });
    vi.spyOn(SupplierProfile, 'findById').mockResolvedValue({
      _id: supplierId,
      organizationId: orgB,
    });

    const token = signAccessToken({ userId, role: ROLES.SUPPLIER, organizationId: orgA });
    const res = await request(app)
      .patch(`/api/suppliers/${supplierId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ displayName: 'Hijacked Name' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('detects refresh token reuse and revokes the entire token family', async () => {
    const userId = '507f1f77bcf86cd799439011';
    const refresh = signRefreshToken({ userId, familyId: 'fam-reuse' });

    vi.spyOn(RefreshSession, 'findOne').mockResolvedValue({
      userId,
      tokenFamily: 'fam-reuse',
      revokedAt: new Date(Date.now() - 10000),
      expiresAt: new Date(Date.now() + 100000),
    });
    const updateManySpy = vi.spyOn(RefreshSession, 'updateMany').mockResolvedValue({ modifiedCount: 2 });
    vi.spyOn(AuditLog, 'create').mockResolvedValue({});

    const res = await request(app).post('/api/auth/refresh').send({ refreshToken: refresh });

    expect(res.status).toBe(401);
    expect(res.body.error.message).toMatch(/reuse detected/i);
    expect(updateManySpy).toHaveBeenCalledWith(
      { tokenFamily: 'fam-reuse', revokedAt: null },
      expect.objectContaining({ $set: expect.objectContaining({ revokedReason: 'reuse_detected' }) })
    );
  });
});
