import { describe, expect, it } from 'vitest';
import { calculateDowntimeImpact } from '../../src/services/downtime.service.js';

describe('Downtime Impact Calculator', () => {
  it('calculates time saved, financial loss avoided, and current downtime cost accurately', () => {
    const result = calculateDowntimeImpact({
      hourlyDowntimeCost: 50000,
      baselineProcurementHours: 24,
      proposedProcurementHours: 3,
      elapsedDowntimeHours: 2,
      estimatedRepairHours: 1.5,
      currency: 'INR',
    });

    expect(result.isEstimate).toBe(true);
    expect(result.metrics.estimatedTimeSavedHours).toBe(21);
    expect(result.metrics.estimatedFinancialLossAvoided).toBe(1050000);
    expect(result.metrics.currentEstimatedDowntimeCost).toBe(100000);
    expect(result.metrics.projectedBaselineTotalHours).toBe(27.5);
    expect(result.metrics.projectedProposedTotalHours).toBe(6.5);
    expect(result.disclaimer).toMatch(/not actual measured financial savings/i);
  });

  it('clamps estimatedTimeSavedHours at 0 when proposed time exceeds baseline', () => {
    const result = calculateDowntimeImpact({
      hourlyDowntimeCost: 10000,
      baselineProcurementHours: 4,
      proposedProcurementHours: 8,
    });

    expect(result.metrics.estimatedTimeSavedHours).toBe(0);
    expect(result.metrics.estimatedFinancialLossAvoided).toBe(0);
  });
});
