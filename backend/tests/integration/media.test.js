import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { SparePart } from '../../src/models/SparePart.model.js';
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

  it('blocks substring/wrong-segment publicId spoofing during image deletion', async () => {
    const token = mockUser(ROLES.SUPPLIER, '507f1f77bcf86cd799439012');
    const res = await request(app)
      .delete('/api/media')
      .set('Authorization', `Bearer ${token}`)
      .send({
        publicId: 'uptimegrid/507f1f77bcf86cd799439012/507f1f77bcf86cd799439099/otherasset123',
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('blocks non-admin upload and PATCH images mutations on shared SparePart with organizationId=null', async () => {
    const token = mockUser(ROLES.SUPPLIER, '507f1f77bcf86cd799439012');
    vi.spyOn(SparePart, 'findById').mockResolvedValue({
      _id: '507f1f77bcf86cd799439055',
      organizationId: null,
      images: [],
      save: vi.fn(),
    });

    const pngBuffer = Buffer.from([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    ]);

    const uploadRes = await request(app)
      .post('/api/media/upload')
      .set('Authorization', `Bearer ${token}`)
      .field('category', 'SPARE_PART')
      .field('targetType', 'part')
      .field('targetId', '507f1f77bcf86cd799439055')
      .attach('image', pngBuffer, { filename: 'part.png', contentType: 'image/png' });

    expect(uploadRes.status).toBe(403);
    expect(uploadRes.body.error.code).toBe('FORBIDDEN');

    const patchRes = await request(app)
      .patch('/api/parts/507f1f77bcf86cd799439055')
      .set('Authorization', `Bearer ${token}`)
      .send({
        images: [
          {
            url: 'https://res.cloudinary.com/demo/image/upload/v1/uptimegrid/spare_part/org1/abc.png',
            publicId: 'uptimegrid/spare_part/507f1f77bcf86cd799439012/abc',
          },
        ],
      });

    expect(patchRes.status).toBe(403);
    expect(patchRes.body.error.code).toBe('FORBIDDEN');
  });
});
