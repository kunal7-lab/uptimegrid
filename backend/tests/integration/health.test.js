import { afterEach, describe, expect, it, vi } from 'vitest';
import mongoose from 'mongoose';
import request from 'supertest';
import * as cloudinaryService from '../../src/services/cloudinary.service.js';

const { isCloudinaryConfiguredSpy } = vi.hoisted(() => ({
  isCloudinaryConfiguredSpy: vi.fn(),
}));

vi.mock('../../src/services/cloudinary.service.js', async (importOriginal) => {
  const actual = await importOriginal();
  isCloudinaryConfiguredSpy.mockImplementation(actual.isCloudinaryConfigured);
  return {
    ...actual,
    isCloudinaryConfigured: (...args) => isCloudinaryConfiguredSpy(...args),
  };
});

import { createApp } from '../../src/app.js';

describe('System health and readiness endpoints', () => {
  const app = createApp();

  afterEach(async () => {
    const actual = await vi.importActual('../../src/services/cloudinary.service.js');
    isCloudinaryConfiguredSpy.mockReset();
    isCloudinaryConfiguredSpy.mockImplementation(actual.isCloudinaryConfigured);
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

  it('GET /api/ready returns 503 when MongoDB is disconnected', async () => {
    const res = await request(app).get('/api/ready');
    expect(res.status).toBe(503);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('SERVICE_UNAVAILABLE');
  });

  it('GET /api/ready uses isCloudinaryConfigured() and returns false for placeholder values', async () => {
    vi.spyOn(mongoose.connection, 'readyState', 'get').mockReturnValue(1);

    isCloudinaryConfiguredSpy.mockImplementationOnce(() =>
      cloudinaryService.parseCloudinaryUrl('cloudinary://<12345>:<your_api_secret>@demo-cloud') !== null
    );
    const placeholderRes = await request(app).get('/api/ready');
    expect(placeholderRes.status).toBe(200);
    expect(isCloudinaryConfiguredSpy).toHaveBeenCalledTimes(1);
    expect(placeholderRes.body.data.cloudinaryConfigured).toBe(false);

    isCloudinaryConfiguredSpy.mockImplementationOnce(() =>
      cloudinaryService.parseCloudinaryUrl('cloudinary://123456:realSecretValue@demo-cloud') !== null
    );
    const validRes = await request(app).get('/api/ready');
    expect(validRes.status).toBe(200);
    expect(isCloudinaryConfiguredSpy).toHaveBeenCalledTimes(2);
    expect(validRes.body.data.cloudinaryConfigured).toBe(true);
  });

  it('returns 404 JSON for unknown routes', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
