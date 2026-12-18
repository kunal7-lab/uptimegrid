import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from '../../src/utils/password.js';
import {
  hashToken,
  parseDurationMs,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from '../../src/utils/jwt.js';
import { haversineDistanceKm } from '../../src/utils/geo.js';

describe('Password & JWT utilities', () => {
  it('hashes and verifies passwords via bcryptjs', async () => {
    const hash = await hashPassword('Industrial#2027');
    expect(hash).not.toBe('Industrial#2027');
    expect(await verifyPassword('Industrial#2027', hash)).toBe(true);
    expect(await verifyPassword('WrongPass', hash)).toBe(false);
  });

  it('enforces token purpose separation between access and refresh tokens', () => {
    const access = signAccessToken({
      userId: '507f1f77bcf86cd799439011',
      role: 'MAINTENANCE_ENGINEER',
      organizationId: '507f1f77bcf86cd799439012',
    });
    const refresh = signRefreshToken({
      userId: '507f1f77bcf86cd799439011',
      familyId: 'fam-1',
    });

    const accessPayload = verifyAccessToken(access);
    expect(accessPayload.sub).toBe('507f1f77bcf86cd799439011');
    expect(accessPayload.purpose).toBe('access');

    const refreshPayload = verifyRefreshToken(refresh);
    expect(refreshPayload.familyId).toBe('fam-1');
    expect(refreshPayload.purpose).toBe('refresh');

    expect(() => verifyRefreshToken(access)).toThrow();
    expect(() => verifyAccessToken(refresh)).toThrow();
  });

  it('hashes tokens deterministically and parses durations', () => {
    expect(hashToken('abc')).toBe(hashToken('abc'));
    expect(hashToken('abc')).not.toBe(hashToken('abd'));
    expect(parseDurationMs('15m')).toBe(900000);
    expect(parseDurationMs('7d')).toBe(7 * 24 * 60 * 60 * 1000);
  });

  it('calculates straight-line Haversine distance between Nagpur MIDC and MIHAN', () => {
    const midcHingna = [78.9942, 21.1165];
    const mihan = [79.0488, 21.0537];
    const distance = haversineDistanceKm(midcHingna, mihan);
    expect(distance).toBeGreaterThan(5);
    expect(distance).toBeLessThan(15);
    expect(haversineDistanceKm(midcHingna, midcHingna)).toBe(0);
  });
});
