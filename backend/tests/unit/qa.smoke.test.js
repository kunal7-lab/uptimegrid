import { describe, expect, it } from 'vitest';
import { calculateDowntimeImpact } from '../../src/services/downtime.service.js';

// Note: seed script production guard is verified by inspecting env.isProduction check in scripts/seed.js
describe('Backend final QA smoke check', () => {
  it('validates downtime service handles zero elapsed downtime cleanly', () => {
    const out = calculateDowntimeImpact({
      hourlyDowntimeCost: 25000,
      baselineProcurementHours: 12,
      proposedProcurementHours: 2,
    });
    expect(out.metrics.estimatedTimeSavedHours).toBe(10);
    expect(out.metrics.estimatedFinancialLossAvoided).toBe(250000);
    expect(out.metrics.currentEstimatedDowntimeCost).toBe(0);
  });
});
