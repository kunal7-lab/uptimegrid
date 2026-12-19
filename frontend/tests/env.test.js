import { describe, expect, it } from 'vitest';
import {
  normalizeApiBaseUrl,
  normalizeSocketUrl,
  resolveApiBaseUrl,
  resolveSocketUrl,
} from '../src/config/env';

describe('Frontend API & Socket URL Resolution', () => {
  it('uses local backend fallback during development on localhost', () => {
    expect(
      resolveApiBaseUrl({ rawUrl: '', isProd: false, hostname: 'localhost' })
    ).toBe('http://localhost:5000/api');
    expect(
      resolveSocketUrl({ rawUrl: '', apiBaseUrl: 'http://localhost:5000/api', isProd: false, hostname: 'localhost' })
    ).toBe('http://localhost:5000');
  });

  it('never falls back to localhost in production builds or deployed hosts', () => {
    expect(
      resolveApiBaseUrl({ rawUrl: '', isProd: true, hostname: 'uptimegrid.vercel.app' })
    ).toBe('https://uptimegrid-backend.onrender.com/api');

    // Even if a localhost URL was accidentally baked or passed in production, override to Render backend
    expect(
      resolveApiBaseUrl({
        rawUrl: 'http://localhost:5000/api',
        isProd: true,
        hostname: 'uptimegrid.vercel.app',
      })
    ).toBe('https://uptimegrid-backend.onrender.com/api');

    expect(
      resolveSocketUrl({
        rawUrl: 'http://localhost:5000',
        isProd: true,
        hostname: 'uptimegrid.vercel.app',
      })
    ).toBe('https://uptimegrid-backend.onrender.com');
  });

  it('normalizes trailing slashes and avoids duplicate or missing /api prefixes', () => {
    expect(normalizeApiBaseUrl('https://uptimegrid-backend.onrender.com')).toBe(
      'https://uptimegrid-backend.onrender.com/api'
    );
    expect(normalizeApiBaseUrl('https://uptimegrid-backend.onrender.com/api/')).toBe(
      'https://uptimegrid-backend.onrender.com/api'
    );
    expect(normalizeApiBaseUrl('https://uptimegrid-backend.onrender.com/api/api/')).toBe(
      'https://uptimegrid-backend.onrender.com/api'
    );
    expect(normalizeSocketUrl('https://uptimegrid-backend.onrender.com/api/')).toBe(
      'https://uptimegrid-backend.onrender.com'
    );
  });
});
