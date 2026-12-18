import { describe, expect, it } from 'vitest';
import { EMERGENCY_STATUS } from '../../src/constants/index.js';
import {
  assertEmergencyTransition,
  isValidEmergencyTransition,
} from '../../src/services/emergency.service.js';

describe('Emergency Request State Machine', () => {
  it('permits valid end-to-end procurement transitions', () => {
    expect(isValidEmergencyTransition(EMERGENCY_STATUS.OPEN, EMERGENCY_STATUS.QUOTED)).toBe(true);
    expect(isValidEmergencyTransition(EMERGENCY_STATUS.QUOTED, EMERGENCY_STATUS.RESERVED)).toBe(true);
    expect(isValidEmergencyTransition(EMERGENCY_STATUS.RESERVED, EMERGENCY_STATUS.DISPATCHED)).toBe(true);
    expect(isValidEmergencyTransition(EMERGENCY_STATUS.DISPATCHED, EMERGENCY_STATUS.DELIVERED)).toBe(true);
    expect(isValidEmergencyTransition(EMERGENCY_STATUS.DELIVERED, EMERGENCY_STATUS.CLOSED)).toBe(true);
    expect(isValidEmergencyTransition(EMERGENCY_STATUS.OPEN, EMERGENCY_STATUS.CANCELLED)).toBe(true);
    expect(isValidEmergencyTransition(EMERGENCY_STATUS.RESERVED, EMERGENCY_STATUS.CANCELLED)).toBe(true);
  });

  it('rejects invalid state transitions with AppError', () => {
    expect(() =>
      assertEmergencyTransition(EMERGENCY_STATUS.OPEN, EMERGENCY_STATUS.DELIVERED)
    ).toThrow(/Invalid emergency request status transition/);

    expect(() =>
      assertEmergencyTransition(EMERGENCY_STATUS.DELIVERED, EMERGENCY_STATUS.CANCELLED)
    ).toThrow(/Invalid emergency request status transition/);

    expect(() =>
      assertEmergencyTransition(EMERGENCY_STATUS.CLOSED, EMERGENCY_STATUS.OPEN)
    ).toThrow(/Invalid emergency request status transition/);
  });
});
