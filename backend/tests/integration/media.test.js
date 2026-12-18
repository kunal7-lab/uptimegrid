import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { User } from '../../src/models/User.model.js';
import { signAccessToken } from '../../src/utils/jwt.js';
import { ROLES } from '../../src/constants/index.js';

describe('Media Upload & Deletion API Security', () => {
  const app = createApp();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  function mockUser(role = ROLES.SUPPLIER, orgId = '507f1f77bcf86cd799439012') {
    const userId = '507f1f77bcf86cd799439011';
    vi.spyOn(User, 'findById').mockReturnValue({
      lean: vi.fn().mockResolvedValue({
        _id: userId,
        name: 'Operator',
        email: 'op@nagpur.in',
        role,
        organizationId: orgId,
        isActive: true,
      }),
    });
    return signAccessToken({ userId, role, organizationId: orgId });
  }

  it('rejects unauthenticated image upload requests with 401', async () => {
    const res = await request(app).post('/api/media/upload');
    expect(res.status).toBe(401);
  });

  it('rejects unsupported SVG upload before touching Cloudinary', async () => {
    const token = mockUser(ROLES.MAINTENANCE_ENGINEER);
    const res = await request(app)
      .post('/api/media/upload')
      .set('Authorization', `Bearer ${token}`)
      .field('category', 'DAMAGED_MACHINERY')
      .attach('image', Buffer.from('<svg></svg>'), {
        filename: 'evil.svg',
        contentType: 'image/svg+xml',
      });

    expect(res.status).toBe(400);
  });

  it('blocks cross-organization image deletion (IDOR protection)', async () => {
    const token = mockUser(ROLES.SUPPLIER, '507f1f77bcf86cd799439012');
    const res = await request(app)
      .delete('/api/media')
      .set('Authorization', `Bearer ${token}`)
      .send({
        publicId: 'uptimegrid/supplier_product/507f1f77bcf86cd799439099/otherasset123',
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });
});
