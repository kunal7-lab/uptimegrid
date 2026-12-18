import { afterEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import * as cloudinaryService from '../../src/services/cloudinary.service.js';

const { isCloudinaryConfiguredSpy, getDatabaseStatusSpy } = vi.hoisted(() => ({
  isCloudinaryConfiguredSpy: vi.fn(),
  getDatabaseStatusSpy: vi.fn(),
}));

vi.mock('../../src/services/cloudinary.service.js', async (importOriginal) => {
  const actual = await importOriginal();
  isCloudinaryConfiguredSpy.mockImplementation(actual.isCloudinaryConfigured);
  return {
    ...actual,
    isCloudinaryConfigured: (...args) => isCloudinaryConfiguredSpy(...args),
  };
});

vi.mock('../../src/config/database.js', async (importOriginal) => {
  const actual = await importOriginal();
  getDatabaseStatusSpy.mockImplementation(actual.getDatabaseStatus);
  return {
    ...actual,
    getDatabaseStatus: (...args) => getDatabaseStatusSpy(...args),
  };
});

import { createApp } from '../../src/app.js';

describe('System health and readiness endpoints', () => {
  const app = createApp();

  afterEach(async () => {
    const [actualCloud, actualDb] = await Promise.all([
      vi.importActual('../../src/services/cloudinary.service.js'),
      vi.importActual('../../src/config/database.js'),
    ]);
    isCloudinaryConfiguredSpy.mockReset();
    isCloudinaryConfiguredSpy.mockImplementation(actualCloud.isCloudinaryConfigured);
    getDatabaseStatusSpy.mockReset();
    getDatabaseStatusSpy.mockImplementation(actualDb.getDatabaseStatus);
    vi.restoreAllMocks();
  });

  it('GET /api/health returns 200 with standard response format and request ID header', async () => {
    const res = await request(app).get('/api/health');

    expect(res.status).toBe(200);
    expect(res.headers['x-request-id']).toBeTruthy();
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.service).toBe('uptimegrid-backend');
  });

  it('GET /api/v1/health mirrors /api/health', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('GET /api/ready returns 503 when PostgreSQL is disconnected', async () => {
    const res = await request(app).get('/api/ready');
    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
  });

  it('GET /api/ready uses isCloudinaryConfigured() and returns false for placeholder values', async () => {
    getDatabaseStatusSpy.mockReturnValue({
      connected: true,
      state: 'connected',
      provider: 'postgresql',
      transactionsSupported: true,
    });

    isCloudinaryConfiguredSpy.mockImplementationOnce(() =>
      cloudinaryService.parseCloudinaryUrl('cloudinary://<12345>:<your_api_secret>@demo-cloud') !== null
    );
    const placeholderRes = await request(app).get('/api/ready');
    expect(placeholderRes.status).toBe(200);
    expect(placeholderRes.body.data.database.provider).toBe('postgresql');
    expect(placeholderRes.body.data.cloudinaryConfigured).toBe(false);

    isCloudinaryConfiguredSpy.mockImplementationOnce(() =>
      cloudinaryService.parseCloudinaryUrl('cloudinary://123456:realSecretValue@demo-cloud') !== null
    );
    const validRes = await request(app).get('/api/ready');
    expect(validRes.status).toBe(200);
    expect(validRes.body.data.cloudinaryConfigured).toBe(true);
  });

  it('returns 503 SERVICE_UNAVAILABLE on DB-dependent routes when database is disconnected while keeping /health and /search/extract functional', async () => {
    getDatabaseStatusSpy.mockReturnValue({
      connected: false,
      state: 'disconnected',
      provider: 'postgresql',
      transactionsSupported: true,
    });
    const dbGuardedApp = createApp();
    dbGuardedApp.set('enforceDbReady', true);

    const partsRes = await request(dbGuardedApp).get('/api/parts');
    expect(partsRes.status).toBe(503);
    expect(partsRes.body.success).toBe(false);
    expect(partsRes.body.error.code).toBe('SERVICE_UNAVAILABLE');

    const loginRes = await request(dbGuardedApp)
      .post('/api/auth/login')
      .send({ email: 'ops@example.test', password: 'Password123!' });
    expect(loginRes.status).toBe(503);
    expect(loginRes.body.error.code).toBe('SERVICE_UNAVAILABLE');

    const searchRes = await request(dbGuardedApp)
      .post('/api/search')
      .send({ text: 'SKF 6205' });
    expect(searchRes.status).toBe(503);

    const healthRes = await request(dbGuardedApp).get('/api/health');
    expect(healthRes.status).toBe(200);

    const extractRes = await request(dbGuardedApp)
      .post('/api/search/extract')
      .send({ text: 'Need two SKF 6205 bearings near Nagpur' });
    expect(extractRes.status).toBe(200);
    expect(extractRes.body.success).toBe(true);
  });

  it('returns 404 JSON for unknown routes', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
