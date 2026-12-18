import { describe, expect, it } from 'vitest';
import { VERIFICATION_STATUS } from '../../src/constants/index.js';
import { rankCandidates, scoreCandidate } from '../../src/services/ranking.service.js';

describe('Explainable Recovery Priority Engine', () => {
  const now = new Date('2026-12-18T12:00:00Z');
  const plantCoords = [78.9942, 21.1165]; // MIDC Hingna

  const baseReq = {
    partNumber: 'SKF-6205-2Z',
    manufacturer: 'SKF',
    category: 'BEARINGS',
    quantity: 2,
    maxDeliveryHours: 4,
    coordinates: plantCoords,
  };

  it('computes recoveryScore using exact formula weights and normalizes components to [0, 1]', () => {
    const candidate = {
      _id: '507f1f77bcf86cd799439001',
      sparePartId: '507f1f77bcf86cd799439010',
      organizationId: '507f1f77bcf86cd799439020',
      partName: 'Deep Groove Ball Bearing 6205-2Z',
      partNumber: 'SKF-6205-2Z',
      normalizedPartNumber: 'SKF62052Z',
      manufacturer: 'SKF',
      normalizedManufacturer: 'SKF',
      category: 'BEARINGS',
      quantity: 10,
      reservedQuantity: 0,
      isAvailable: true,
      estimatedDispatchHours: 2,
      lastStockConfirmedAt: now,
      stockConfirmationCount: 5,
      warehouseLocation: { type: 'Point', coordinates: [78.9942, 21.1165] },
      supplierId: {
        _id: '507f1f77bcf86cd799439030',
        displayName: 'Apex Bearings MIDC',
        verificationStatus: VERIFICATION_STATUS.VERIFIED,
      },
    };

    const scored = scoreCandidate(candidate, baseReq, { now, referenceCoordinates: plantCoords });
    const { T, A, E, D, V } = scored.scoreBreakdown;

    for (const val of [T, A, E, D, V]) {
      expect(val).toBeGreaterThanOrEqual(0);
      expect(val).toBeLessThanOrEqual(1);
    }

    const expected = Number((100 * (0.4 * T + 0.25 * A + 0.2 * E + 0.1 * D + 0.05 * V)).toFixed(2));
    expect(scored.recoveryScore).toBe(expected);
    expect(scored.matchTier).toBe('EXACT');
    expect(scored.isActionable).toBe(true);
    expect(scored.distanceNote).toMatch(/Straight-line/i);
  });

  it('orders exact actionable matches above potential and out-of-stock candidates deterministically', () => {
    const exactActionable = {
      _id: '507f1f77bcf86cd799439001',
      partName: 'Bearing 6205-2Z',
      partNumber: 'SKF-6205-2Z',
      manufacturer: 'SKF',
      category: 'BEARINGS',
      quantity: 8,
      reservedQuantity: 0,
      isAvailable: true,
      estimatedDispatchHours: 2,
      lastStockConfirmedAt: now,
      warehouseLocation: { type: 'Point', coordinates: [79.0488, 21.0537] },
      supplierId: { verificationStatus: VERIFICATION_STATUS.VERIFIED },
    };

    const potentialSeries = {
      _id: '507f1f77bcf86cd799439002',
      partName: 'Bearing 6205 Open',
      partNumber: 'SKF-6205',
      manufacturer: 'SKF',
      category: 'BEARINGS',
      quantity: 20,
      reservedQuantity: 0,
      isAvailable: true,
      estimatedDispatchHours: 1,
      lastStockConfirmedAt: now,
      warehouseLocation: { type: 'Point', coordinates: [78.9942, 21.1165] },
      supplierId: { verificationStatus: VERIFICATION_STATUS.VERIFIED },
    };

    const insufficientStock = {
      _id: '507f1f77bcf86cd799439003',
      partName: 'Bearing 6205-2Z',
      partNumber: 'SKF-6205-2Z',
      manufacturer: 'SKF',
      category: 'BEARINGS',
      quantity: 1,
      reservedQuantity: 0,
      isAvailable: true,
      estimatedDispatchHours: 1,
      lastStockConfirmedAt: now,
      warehouseLocation: { type: 'Point', coordinates: [78.9942, 21.1165] },
      supplierId: { verificationStatus: VERIFICATION_STATUS.VERIFIED },
    };

    const ranked1 = rankCandidates([insufficientStock, potentialSeries, exactActionable], baseReq, {
      now,
      referenceCoordinates: plantCoords,
    });
    const ranked2 = rankCandidates([potentialSeries, exactActionable, insufficientStock], baseReq, {
      now,
      referenceCoordinates: plantCoords,
    });

    expect(ranked1.map((r) => r.inventoryId)).toEqual(ranked2.map((r) => r.inventoryId));
    expect(ranked1[0].inventoryId).toBe('507f1f77bcf86cd799439001');
    expect(ranked1[1].inventoryId).toBe('507f1f77bcf86cd799439002');
    expect(ranked1[2].inventoryId).toBe('507f1f77bcf86cd799439003');
    expect(ranked1[2].isActionable).toBe(false);
  });
});
