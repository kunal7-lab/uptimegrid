import { describe, expect, it } from 'vitest';
import { STOCK_CONFIDENCE_LABELS, VERIFICATION_STATUS } from '../../src/constants/index.js';
import { evaluateStockConfidence } from '../../src/services/stockConfidence.service.js';

describe('Stock Confidence Engine', () => {
  const now = new Date('2026-12-18T12:00:00Z');

  it('marks recently confirmed verified stock as Recently confirmed', () => {
    const result = evaluateStockConfidence(
      {
        quantity: 10,
        reservedQuantity: 2,
        isAvailable: true,
        lastStockConfirmedAt: new Date('2026-12-18T06:00:00Z'),
        stockConfirmationCount: 5,
        supplierId: { verificationStatus: VERIFICATION_STATUS.VERIFIED },
      },
      { now }
    );

    expect(result.label).toBe(STOCK_CONFIDENCE_LABELS.RECENTLY_CONFIRMED);
    expect(result.score).toBeGreaterThanOrEqual(70);
    expect(result.isHeuristic).toBe(true);
    expect(result.availableQuantity).toBe(8);
  });

  it('marks 5-day-old stock as Confirmation recommended', () => {
    const result = evaluateStockConfidence(
      {
        quantity: 4,
        reservedQuantity: 0,
        isAvailable: true,
        lastStockConfirmedAt: new Date('2026-12-13T12:00:00Z'),
        stockConfirmationCount: 2,
        supplierId: { verificationStatus: VERIFICATION_STATUS.VERIFIED },
      },
      { now }
    );

    expect(result.label).toBe(STOCK_CONFIDENCE_LABELS.CONFIRMATION_RECOMMENDED);
    expect(result.requiresConfirmation).toBe(true);
  });

  it('marks 30-day-old stock as Stale inventory with warning disclaimer', () => {
    const result = evaluateStockConfidence(
      {
        quantity: 5,
        reservedQuantity: 0,
        isAvailable: true,
        lastStockConfirmedAt: new Date('2026-11-18T12:00:00Z'),
        stockConfirmationCount: 1,
        supplierId: { verificationStatus: VERIFICATION_STATUS.UNVERIFIED },
      },
      { now }
    );

    expect(result.label).toBe(STOCK_CONFIDENCE_LABELS.STALE_INVENTORY);
    expect(result.disclaimer).toMatch(/do not treat as guaranteed stock/i);
  });

  it('returns score 0 when no unreserved stock is available', () => {
    const result = evaluateStockConfidence(
      {
        quantity: 3,
        reservedQuantity: 3,
        isAvailable: true,
        lastStockConfirmedAt: now,
      },
      { now }
    );
    expect(result.score).toBe(0);
    expect(result.availableQuantity).toBe(0);
  });
});
