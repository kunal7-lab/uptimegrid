import { describe, expect, it } from 'vitest';
import { isOriginAllowed, validateEnv } from '../../src/config/env.js';

describe('validateEnv', () => {
  it('provides safe defaults in test environment', () => {
    const config = validateEnv({ NODE_ENV: 'test' });
    expect(config.NODE_ENV).toBe('test');
    expect(config.PORT).toBe(5000);
    expect(config.JWT_SECRET.length).toBeGreaterThanOrEqual(32);
    expect(config.allowedOrigins).toEqual(['http://localhost:5173']);
  });

  it('rejects missing DATABASE_URL, invalid scheme, and short secrets in production', () => {
    expect(() =>
      validateEnv({
        NODE_ENV: 'production',
        JWT_SECRET: 'short',
        JWT_REFRESH_SECRET: 'short',
      })
    ).toThrow(/Environment validation failed/);

    expect(() =>
      validateEnv({
        NODE_ENV: 'development',
        DATABASE_URL: 'mongodb://localhost:27017/uptimegrid',
      })
    ).toThrow(/postgres/i);
  });

  it('parses comma-separated CLIENT_URL origins and trims trailing slashes', () => {
    const config = validateEnv({
      NODE_ENV: 'development',
      CLIENT_URL: 'http://localhost:5173/, https://uptimegrid.example.com/',
    });
    expect(config.allowedOrigins).toEqual([
      'http://localhost:5173',
      'https://uptimegrid.example.com',
    ]);
  });

  it('matches exact and wildcard subdomain origins securely via isOriginAllowed', () => {
    const allowed = ['https://uptimegrid.vercel.app', 'https://uptimegrid-*.vercel.app'];
    expect(isOriginAllowed('https://uptimegrid.vercel.app', allowed)).toBe(true);
    expect(isOriginAllowed('https://uptimegrid.vercel.app/', allowed)).toBe(true);
    expect(isOriginAllowed('https://uptimegrid-git-feat.vercel.app', allowed)).toBe(true);
    expect(isOriginAllowed('https://evil-site.vercel.app', allowed)).toBe(false);
    expect(isOriginAllowed('https://uptimegrid.vercel.app.evil.com', allowed)).toBe(false);
  });
});
