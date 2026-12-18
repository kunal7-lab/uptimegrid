import { describe, expect, it } from 'vitest';
import { validateEnv } from '../../src/config/env.js';

describe('validateEnv', () => {
  it('provides safe defaults in test environment', () => {
    const config = validateEnv({ NODE_ENV: 'test' });
    expect(config.NODE_ENV).toBe('test');
    expect(config.PORT).toBe(5000);
    expect(config.JWT_SECRET.length).toBeGreaterThanOrEqual(32);
    expect(config.allowedOrigins).toEqual(['http://localhost:5173']);
  });

  it('rejects missing MONGODB_URI and short secrets in production', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        JWT_SECRET: 'short',
        JWT_REFRESH_SECRET: 'short',
      })
    ).toThrow(/Environment validation failed/);
  });

  it('parses comma-separated CLIENT_URL origins', () => {
    const config = validateEnv({
      NODE_ENV: 'development',
      CLIENT_URL: 'http://localhost:5173, https://uptimegrid.example.com',
    });
    expect(config.allowedOrigins).toEqual([
      'http://localhost:5173',
      'https://uptimegrid.example.com',
    ]);
  });
});
