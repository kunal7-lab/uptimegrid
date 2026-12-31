import { afterEach, describe, expect, it, vi } from 'vitest';
import { prisma } from '../../src/config/database.js';
import { ROLES } from '../../src/constants/index.js';
import { rankCandidates } from '../../src/services/ranking.service.js';
import { toInventoryDto } from '../../src/utils/prismaMappers.js';
import { imageAssetInputSchema } from '../../src/validators/common.validator.js';
import {
  assertAssetOwnership,
  assertCategoryRolePermission,
  isCloudinaryConfigured,
  parseCloudinaryUrl,
  removeIndustrialImage,
  sanitizeCloudinaryError,
  uploadIndustrialImage,
} from '../../src/services/cloudinary.service.js';
import { MAX_IMAGE_BYTES, validateImageUpload } from '../../src/utils/imageValidator.js';

// Minimal valid 1x1 PNG binary header + IHDR bytes (>= 12 bytes)
const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

const VALID_JPEG_BUFFER = Buffer.from([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46,
  0x49, 0x46, 0x00, 0x01,
]);

describe('Cloudinary Security, Validation & Service Layer', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('validates genuine PNG/JPEG magic bytes and rejects disguised SVG or spoofed payloads', () => {
    const pngRes = validateImageUpload({
      buffer: VALID_PNG_BUFFER,
      mimetype: 'image/png',
      originalname: 'bearing.png',
    });
    expect(pngRes.format).toBe('png');
    expect(pngRes.checksum).toHaveLength(64);

    const jpgRes = validateImageUpload({
      buffer: VALID_JPEG_BUFFER,
      mimetype: 'image/jpeg',
      originalname: 'motor.jpg',
    });
    expect(jpgRes.format).toBe('jpeg');

    // Spoofed SVG disguised as PNG
    expect(() =>
      validateImageUpload({
        buffer: Buffer.from('<svg onload="alert(1)"><script>evil()</script></svg>'),
        mimetype: 'image/png',
        originalname: 'malicious.png',
      })
    ).toThrow(/valid JPEG, PNG, or WebP image signature/i);

    // Oversized buffer rejected
    expect(() =>
      validateImageUpload({
        buffer: Buffer.alloc(MAX_IMAGE_BYTES + 1, 0xff),
        mimetype: 'image/jpeg',
        originalname: 'huge.jpg',
      })
    ).toThrow(/5 MB/i);
  });

  it('parses CLOUDINARY_URL safely and redacts secrets in error logs', () => {
    expect(parseCloudinaryUrl('cloudinary://12345:secretXYZ@my-cloud')).toEqual({
      cloud_name: 'my-cloud',
      api_key: '12345',
      api_secret: 'secretXYZ',
      secure: true,
    });
    expect(parseCloudinaryUrl('https://invalid')).toBeNull();
    expect(parseCloudinaryUrl('cloudinary://<12345>:<your_api_secret>@demo')).toBeNull();

    const clean = sanitizeCloudinaryError(
      new Error('Failed calling cloudinary://99999:topSecret123@demo-cloud')
    );
    expect(clean).not.toContain('topSecret123');
    expect(clean).toContain('cloudinary://***:***@demo-cloud');
  });

  it('enforces role and organization ownership on uploads and deletions', () => {
    expect(() =>
      assertCategoryRolePermission({ role: ROLES.MAINTENANCE_ENGINEER }, 'SUPPLIER_PRODUCT')
    ).toThrow(/not authorized/i);

    expect(() =>
      assertCategoryRolePermission({ role: ROLES.MAINTENANCE_ENGINEER }, 'DAMAGED_MACHINERY')
    ).not.toThrow();

    expect(() =>
      assertAssetOwnership(
        { role: ROLES.SUPPLIER, organizationId: 'org-A' },
        'uptimegrid/supplier_product/org-B/abc123'
      )
    ).toThrow(/another organization/i);

    expect(() =>
      assertAssetOwnership(
        { role: ROLES.SUPPLIER, organizationId: 'org-A' },
        'uptimegrid/supplier_product/org-A/abc123'
      )
    ).not.toThrow();

    // Strict segment ownership blocks wrong-segment placement, prefix collisions, and traversal
    expect(() =>
      assertAssetOwnership(
        { role: ROLES.SUPPLIER, organizationId: 'org-A' },
        'uptimegrid/org-A/org-B/abc123'
      )
    ).toThrow(/another organization/i);

    expect(() =>
      assertAssetOwnership(
        { role: ROLES.SUPPLIER, organizationId: 'org-A' },
        'uptimegrid/supplier_product/org-A-spoof/abc123'
      )
    ).toThrow(/another organization/i);

    expect(() =>
      assertAssetOwnership(
        { role: ROLES.SUPPLIER, organizationId: 'org-A' },
        'uptimegrid/supplier_product/org-A/../org-B/abc123'
      )
    ).toThrow(/Invalid asset scope/i);

    expect(() =>
      assertAssetOwnership(
        { role: ROLES.SUPPLIER, organizationId: 'org-A' },
        'uptimegrid/supplier_product/org-A'
      )
    ).toThrow(/Invalid asset scope/i);

    expect(isCloudinaryConfigured('cloudinary://<123>:<your_api_secret>@demo')).toBe(false);
    expect(isCloudinaryConfigured('cloudinary://123456:validSecret@demo-cloud')).toBe(true);
  });

  it('blocks non-admin modification of SparePart images when organizationId is null', async () => {
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({});
    const partDoc = {
      id: 'part-global-1',
      organizationId: null,
      images: [
        {
          publicId: 'uptimegrid/spare_part/admin/asset1',
          url: 'https://res.cloudinary.com/demo/image/upload/v1/uptimegrid/spare_part/admin/asset1.png',
        },
      ],
    };
    vi.spyOn(prisma.sparePart, 'findUnique').mockResolvedValue(partDoc);
    const updatePartSpy = vi.spyOn(prisma.sparePart, 'update').mockResolvedValue(partDoc);

    const mockClient = {
      uploader: {
        upload_stream(_opts, cb) {
          return {
            end() {
              cb(null, {
                secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/uptimegrid/spare_part/admin/new.png',
                public_id: 'uptimegrid/spare_part/admin/new',
                width: 100,
                height: 100,
                format: 'png',
                bytes: 1200,
              });
            },
          };
        },
        destroy: vi.fn().mockResolvedValue({ result: 'ok' }),
      },
    };

    await expect(
      uploadIndustrialImage(
        { id: 'u-sup', role: ROLES.SUPPLIER, organizationId: 'org-1' },
        { buffer: VALID_PNG_BUFFER, mimetype: 'image/png', originalname: 'p.png' },
        { category: 'SPARE_PART', targetType: 'part', targetId: 'part-global-1' },
        {},
        { cloudinaryClient: mockClient }
      )
    ).rejects.toThrow(/permission to modify this spare part/i);

    await expect(
      uploadIndustrialImage(
        { id: 'u-eng', role: ROLES.MAINTENANCE_ENGINEER, organizationId: 'org-1' },
        { buffer: VALID_PNG_BUFFER, mimetype: 'image/png', originalname: 'p.png' },
        { category: 'SPARE_PART', targetType: 'part', targetId: 'part-global-1' },
        {},
        { cloudinaryClient: mockClient }
      )
    ).rejects.toThrow(/not authorized/i);

    const adminRes = await uploadIndustrialImage(
      { id: 'u-admin', role: ROLES.ADMINISTRATOR, organizationId: null },
      { buffer: VALID_PNG_BUFFER, mimetype: 'image/png', originalname: 'p.png' },
      { category: 'SPARE_PART', targetType: 'part', targetId: 'part-global-1' },
      {},
      { cloudinaryClient: mockClient }
    );
    expect(adminRes.image.publicId).toBe('uptimegrid/spare_part/admin/new');
    expect(updatePartSpy).toHaveBeenCalledTimes(1);
  });

  it('uploads with optimization transformations, replaces old assets, and deletes cleanly (mocked SDK)', async () => {
    vi.spyOn(prisma.auditLog, 'create').mockResolvedValue({});
    const destroyMock = vi.fn().mockResolvedValue({ result: 'ok' });
    let capturedOptions = null;

    const mockClient = {
      uploader: {
        upload_stream(options, cb) {
          capturedOptions = options;
          return {
            end() {
              cb(null, {
                secure_url: 'https://res.cloudinary.com/demo/image/upload/v1/uptimegrid/damaged_machinery/org-1/hash.png',
                public_id: options.public_id,
                width: 800,
                height: 600,
                format: 'webp',
                bytes: 42000,
              });
            },
          };
        },
        destroy: destroyMock,
      },
    };

    const user = { id: 'u-1', role: ROLES.MAINTENANCE_ENGINEER, organizationId: 'org-1' };
    const uploadRes = await uploadIndustrialImage(
      user,
      { buffer: VALID_PNG_BUFFER, mimetype: 'image/png', originalname: 'crack.png' },
      {
        category: 'DAMAGED_MACHINERY',
        caption: 'Cracked spindle housing',
        replacePublicId: 'uptimegrid/damaged_machinery/org-1/oldhash123',
      },
      { ipAddress: '127.0.0.1' },
      { cloudinaryClient: mockClient }
    );

    expect(uploadRes.image.url).toMatch(/^https:\/\/res\.cloudinary\.com\//);
    expect(uploadRes.image.publicId).toMatch(/^uptimegrid\/damaged_machinery\/org-1\//);
    expect(capturedOptions.overwrite).toBe(false);
    expect(capturedOptions.transformation[0]).toMatchObject({
      width: 1600,
      height: 1600,
      crop: 'limit',
      quality: 'auto:good',
      fetch_format: 'auto',
    });
    expect(destroyMock).toHaveBeenCalledWith(
      'uptimegrid/damaged_machinery/org-1/oldhash123',
      expect.objectContaining({ resource_type: 'image' })
    );

    const delRes = await removeIndustrialImage(
      user,
      { publicId: uploadRes.image.publicId },
      { ipAddress: '127.0.0.1' },
      { cloudinaryClient: mockClient }
    );
    expect(delRes.deleted).toBe(true);
  });

  it('propagates SparePart images into Inventory DTO and ranking when inventory images are empty, and accepts nullish metadata', () => {
    const partPhoto = {
      url: 'https://res.cloudinary.com/demo/image/upload/v1/uptimegrid/spare_part/org-1/bearing.png',
      publicId: 'uptimegrid/spare_part/org-1/bearing',
      category: 'SPARE_PART',
      caption: null,
      checksum: null,
      width: null,
      height: null,
      format: 'png',
      bytes: null,
    };

    const parsed = imageAssetInputSchema.parse(partPhoto);
    expect(parsed.url).toBe(partPhoto.url);
    expect(parsed.caption).toBeUndefined();
    expect(parsed.width).toBeUndefined();

    const dto = toInventoryDto({
      id: 'inv-1',
      organizationId: 'org-1',
      sparePartId: 'part-1',
      partName: 'SKF 6205 Bearing',
      partNumber: 'SKF-6205',
      manufacturer: 'SKF',
      category: 'BEARINGS',
      quantity: 4,
      reservedQuantity: 0,
      images: [],
      sparePart: {
        id: 'part-1',
        images: [parsed],
      },
    });
    expect(dto.images).toHaveLength(1);
    expect(dto.images[0].url).toBe(partPhoto.url);

    const [ranked] = rankCandidates(
      [
        {
          ...dto,
          images: [],
          sparePart: { id: 'part-1', images: [parsed] },
        },
      ],
      { partNumber: 'SKF-6205', manufacturer: 'SKF', quantity: 1 }
    );
    expect(ranked.images).toHaveLength(1);
    expect(ranked.images[0].url).toBe(partPhoto.url);
  });
});
