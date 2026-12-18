import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearGoogleJwksCache,
  verifyGoogleIdToken,
} from '../../src/services/googleAuth.service.js';

const CLIENT_ID = '1234567890-testclient.apps.googleusercontent.com';

function createTestRsaKeypair(kid = 'google-test-kid-1') {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const jwk = publicKey.export({ format: 'jwk' });
  jwk.kid = kid;
  jwk.alg = 'RS256';
  jwk.use = 'sig';
  return { jwk, privateKey, kid };
}

describe('Google ID-token verification (GIS without Client Secret)', () => {
  beforeEach(() => {
    clearGoogleJwksCache();
  });

  it('verifies a genuine RS256 Google ID token using public JWK without a client secret', async () => {
    const { jwk, privateKey, kid } = createTestRsaKeypair();
    const token = jwt.sign(
      {
        sub: '109876543210987654321',
        email: 'Engineer@Plant.IN',
        email_verified: true,
        name: 'Aarav Deshmukh',
        picture: 'https://example.com/avatar.png',
      },
      privateKey,
      {
        algorithm: 'RS256',
        keyid: kid,
        issuer: 'https://accounts.google.com',
        audience: CLIENT_ID,
        expiresIn: '10m',
      }
    );

    const fetchJwks = vi.fn().mockResolvedValue([jwk]);
    const verified = await verifyGoogleIdToken(token, {
      clientId: CLIENT_ID,
      fetchJwks,
    });

    expect(verified).toEqual({
      googleId: '109876543210987654321',
      email: 'engineer@plant.in',
      name: 'Aarav Deshmukh',
      emailVerified: true,
      picture: 'https://example.com/avatar.png',
    });
    expect(fetchJwks).toHaveBeenCalledTimes(1);
  });

  it('fails cleanly with 503 when GOOGLE_CLIENT_ID is not configured', async () => {
    await expect(
      verifyGoogleIdToken('header.payload.signature', { clientId: '' })
    ).rejects.toMatchObject({ statusCode: 503, code: 'SERVICE_UNAVAILABLE' });
  });

  it('rejects tokens issued for a different OAuth Client ID audience', async () => {
    const { jwk, privateKey, kid } = createTestRsaKeypair();
    const token = jwt.sign(
      { sub: '111', email: 'user@plant.in', email_verified: true, name: 'Test User' },
      privateKey,
      {
        algorithm: 'RS256',
        keyid: kid,
        issuer: 'https://accounts.google.com',
        audience: 'wrong-client-id.apps.googleusercontent.com',
        expiresIn: '10m',
      }
    );

    await expect(
      verifyGoogleIdToken(token, {
        clientId: CLIENT_ID,
        fetchJwks: vi.fn().mockResolvedValue([jwk]),
      })
    ).rejects.toMatchObject({ statusCode: 401, code: 'UNAUTHORIZED' });
  });

  it('rejects unverified Google email accounts', async () => {
    const { jwk, privateKey, kid } = createTestRsaKeypair();
    const token = jwt.sign(
      { sub: '111', email: 'unverified@plant.in', email_verified: false, name: 'Test User' },
      privateKey,
      {
        algorithm: 'RS256',
        keyid: kid,
        issuer: 'https://accounts.google.com',
        audience: CLIENT_ID,
        expiresIn: '10m',
      }
    );

    await expect(
      verifyGoogleIdToken(token, {
        clientId: CLIENT_ID,
        fetchJwks: vi.fn().mockResolvedValue([jwk]),
      })
    ).rejects.toMatchObject({ statusCode: 401, code: 'UNAUTHORIZED' });
  });

  it('rejects HS256 / non-RS256 tokens before signature checks', async () => {
    const token = jwt.sign(
      { sub: '111', email: 'user@plant.in', email_verified: true },
      'symmetric-secret',
      { algorithm: 'HS256', header: { alg: 'HS256', kid: 'test-kid' } }
    );

    const fetchJwks = vi.fn();
    await expect(
      verifyGoogleIdToken(token, { clientId: CLIENT_ID, fetchJwks })
    ).rejects.toMatchObject({ statusCode: 401, code: 'UNAUTHORIZED' });
    expect(fetchJwks).not.toHaveBeenCalled();
  });

  it('refreshes Google JWKS cache when an unseen kid is presented', async () => {
    const oldKeys = createTestRsaKeypair('old-kid');
    const newKeys = createTestRsaKeypair('rotated-kid');
    const token = jwt.sign(
      { sub: '222', email: 'ops@plant.in', email_verified: true, name: 'Ops Lead' },
      newKeys.privateKey,
      {
        algorithm: 'RS256',
        keyid: newKeys.kid,
        issuer: 'accounts.google.com',
        audience: CLIENT_ID,
        expiresIn: '10m',
      }
    );

    const fetchJwks = vi
      .fn()
      .mockResolvedValueOnce([oldKeys.jwk])
      .mockResolvedValueOnce([oldKeys.jwk, newKeys.jwk]);

    const verified = await verifyGoogleIdToken(token, {
      clientId: CLIENT_ID,
      fetchJwks,
    });

    expect(verified.email).toBe('ops@plant.in');
    expect(fetchJwks).toHaveBeenCalledTimes(2);
    expect(fetchJwks).toHaveBeenNthCalledWith(2, expect.objectContaining({ forceRefresh: true }));
  });
});
