import crypto from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { User } from '../../src/models/User.model.js';
import {
  clearFcmTokenCache,
  getFcmAccessToken,
  isFcmConfigured,
  sendFcmNotificationsForOrgs,
} from '../../src/services/fcm.service.js';

describe('Firebase Cloud Messaging (FCM) HTTP v1 service', () => {
  beforeEach(() => {
    clearFcmTokenCache();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('skips push dispatch cleanly when Firebase Admin credentials are not configured', async () => {
    expect(
      isFcmConfigured({
        FIREBASE_PROJECT_ID: 'uptimegrid-db762',
        FIREBASE_CLIENT_EMAIL: '',
        FIREBASE_PRIVATE_KEY: '',
      })
    ).toBe(false);

    const res = await sendFcmNotificationsForOrgs(
      { targetOrgIds: ['org-1'], title: 'SOS', message: 'Urgent' },
      { projectId: 'uptimegrid-db762', clientEmail: '', privateKey: '' }
    );
    expect(res).toEqual({ sent: 0, skipped: true, reason: 'FCM_NOT_CONFIGURED' });
  });

  it('exchanges RS256 service-account assertion for an OAuth2 access token', async () => {
    const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
    const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });

    const fetchFn = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ access_token: 'mock-oauth-token', expires_in: 3600 }),
    });

    const token = await getFcmAccessToken({
      clientEmail: '"firebase-adminsdk@uptimegrid-db762.iam.gserviceaccount.com",',
      privateKey: `"${pem.replace(/\n/g, '\\n')}",`,
      fetchFn,
    });

    expect(token).toBe('mock-oauth-token');
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0][0]).toBe('https://oauth2.googleapis.com/token');
  });

  it('dispatches FCM v1 notifications and prunes unregistered device tokens', async () => {
    vi.spyOn(User, 'find').mockReturnValue({
      select: () => ({
        lean: vi.fn().mockResolvedValue([
          {
            _id: 'u1',
            fcmTokens: [
              { token: 'valid-device-token-1234567890' },
              { token: 'stale-device-token-1234567890' },
            ],
          },
        ]),
      }),
    });
    const updateManySpy = vi.spyOn(User, 'updateMany').mockResolvedValue({ modifiedCount: 1 });

    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ name: 'msg/1' }) })
      .mockResolvedValueOnce({
        ok: false,
        json: async () => ({ error: { details: [{ errorCode: 'UNREGISTERED' }] } }),
      });

    const result = await sendFcmNotificationsForOrgs(
      {
        targetOrgIds: ['org-1'],
        title: 'New Emergency SOS',
        message: 'Bearing 6205 urgent',
        type: 'EMERGENCY_REQUEST_CREATED',
        resourceType: 'EmergencyRequest',
        resourceId: 'req-123',
      },
      {
        projectId: 'uptimegrid-db762',
        clientEmail: 'sa@uptimegrid-db762.iam.gserviceaccount.com',
        privateKey: 'unused-when-accessToken-injected',
        accessToken: 'test-bearer',
        fetchFn,
      }
    );

    expect(result).toEqual({ sent: 1, invalidRemoved: 1, skipped: false });
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(fetchFn.mock.calls[0][0]).toBe(
      'https://fcm.googleapis.com/v1/projects/uptimegrid-db762/messages:send'
    );
    expect(updateManySpy).toHaveBeenCalledWith(
      { 'fcmTokens.token': { $in: ['stale-device-token-1234567890'] } },
      { $pull: { fcmTokens: { token: { $in: ['stale-device-token-1234567890'] } } } }
    );
  });
});
