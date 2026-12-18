import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/database.js';
import { VERIFICATION_STATUS } from '../../src/constants/index.js';

describe('Intelligent Search & Extraction Endpoints', () => {
  const app = createApp();

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('POST /api/search/extract returns structured fields via deterministic fallback', async () => {
    const res = await request(app)
      .post('/api/search/extract')
      .send({
        text: 'Our CNC machine requires an SKF 6205 bearing urgently. Need two units within three hours near Nagpur MIDC.',
      });

    expect(res.status).toBe(200);
    expect(res.headers['ratelimit-limit']).toBeTruthy();
    expect(res.body.success).toBe(true);
    expect(res.body.data.extracted.manufacturer).toBe('SKF');
    expect(res.body.data.extracted.partNumber).toBe('6205');
    expect(res.body.data.extracted.quantity).toBe(2);
    expect(res.body.data.extracted.maxDeliveryHours).toBe(3);
  });

  it('POST /api/search separates exactMatches, potentialMatches, and alternativeParts', async () => {
    vi.spyOn(prisma.sparePart, 'findMany').mockResolvedValue([
      { normalizedPartNumber: 'SKF62052Z', alternativePartNumbers: ['FAG-6205-2ZR'] },
    ]);

    const mockCandidates = [
      {
        id: '507f1f77bcf86cd799439001',
        sparePartId: '507f1f77bcf86cd799439101',
        organizationId: '507f1f77bcf86cd799439201',
        partName: 'Deep Groove Ball Bearing 6205-2Z',
        partNumber: 'SKF-6205-2Z',
        normalizedPartNumber: 'SKF62052Z',
        manufacturer: 'SKF',
        normalizedManufacturer: 'SKF',
        category: 'BEARINGS',
        machineModels: [],
        technicalSpecs: {},
        quantity: 12,
        reservedQuantity: 2,
        isAvailable: true,
        estimatedDispatchHours: 2,
        lastStockConfirmedAt: new Date(),
        stockConfirmationCount: 4,
        longitude: 78.9942,
        latitude: 21.1165,
        images: [],
        supplier: {
          id: '507f1f77bcf86cd799439301',
          displayName: 'Hingna Bearings Co.',
          verificationStatus: VERIFICATION_STATUS.VERIFIED,
          averageDispatchHours: 2,
          reliabilityScore: 92,
          address: {},
          longitude: 78.9942,
          latitude: 21.1165,
        },
      },
      {
        id: '507f1f77bcf86cd799439002',
        sparePartId: '507f1f77bcf86cd799439102',
        organizationId: '507f1f77bcf86cd799439202',
        partName: 'Ball Bearing 6205 Open Type',
        partNumber: 'SKF-6205',
        normalizedPartNumber: 'SKF6205',
        manufacturer: 'SKF',
        normalizedManufacturer: 'SKF',
        category: 'BEARINGS',
        machineModels: [],
        technicalSpecs: {},
        quantity: 5,
        reservedQuantity: 0,
        isAvailable: true,
        estimatedDispatchHours: 3,
        lastStockConfirmedAt: new Date(),
        stockConfirmationCount: 2,
        longitude: 79.0488,
        latitude: 21.0537,
        images: [],
        supplier: {
          id: '507f1f77bcf86cd799439302',
          displayName: 'MIHAN Industrial Supply',
          verificationStatus: VERIFICATION_STATUS.VERIFIED,
          averageDispatchHours: 3,
          reliabilityScore: 88,
          address: {},
          longitude: 79.0488,
          latitude: 21.0537,
        },
      },
      {
        id: '507f1f77bcf86cd799439003',
        sparePartId: '507f1f77bcf86cd799439103',
        organizationId: '507f1f77bcf86cd799439203',
        partName: 'FAG Ball Bearing 6205-2ZR',
        partNumber: 'FAG-6205-2ZR',
        normalizedPartNumber: 'FAG62052ZR',
        manufacturer: 'FAG',
        normalizedManufacturer: 'FAG',
        category: 'BEARINGS',
        machineModels: [],
        technicalSpecs: {},
        quantity: 6,
        reservedQuantity: 0,
        isAvailable: true,
        estimatedDispatchHours: 4,
        lastStockConfirmedAt: new Date(),
        stockConfirmationCount: 1,
        longitude: 78.9612,
        latitude: 20.9278,
        images: [],
        supplier: {
          id: '507f1f77bcf86cd799439303',
          displayName: 'Butibori Engineering Depot',
          verificationStatus: VERIFICATION_STATUS.UNVERIFIED,
          averageDispatchHours: 4,
          reliabilityScore: 70,
          address: {},
          longitude: 78.9612,
          latitude: 20.9278,
        },
      },
    ];

    vi.spyOn(prisma.inventory, 'findMany').mockResolvedValue(mockCandidates);

    const res = await request(app)
      .post('/api/search')
      .send({
        partNumber: 'SKF-6205-2Z',
        manufacturer: 'SKF',
        category: 'BEARINGS',
        quantity: 2,
        maxDeliveryHours: 4,
        coordinates: { longitude: 78.9942, latitude: 21.1165 },
      });

    expect(res.status).toBe(200);
    expect(res.headers['ratelimit-limit']).toBeTruthy();
    expect(res.body.success).toBe(true);
    expect(res.body.data.buckets.exactMatches.length).toBe(1);
    expect(res.body.data.buckets.exactMatches[0].partNumber).toBe('SKF-6205-2Z');
    expect(res.body.data.buckets.potentialMatches.length).toBe(1);
    expect(res.body.data.buckets.potentialMatches[0].partNumber).toBe('SKF-6205');
    expect(res.body.data.buckets.alternativeParts.length).toBe(1);
    expect(res.body.data.buckets.alternativeParts[0].requiresTechnicalVerification).toBe(true);
  });
});
