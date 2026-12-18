import { describe, expect, it } from 'vitest';
import {
  extractDbName,
  normalizePostgresUrl,
  sanitizeDatabaseUri,
} from '../../src/config/database.js';
import { redactSensitive } from '../../src/utils/logger.js';

describe('PostgreSQL database configuration & Neon pooling normalization', () => {
  it('masks credentials in PostgreSQL connection strings without altering host or db', () => {
    expect(
      sanitizeDatabaseUri(
        'postgresql://neondb_owner:s3cr3tPass@ep-cool-rain-123-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require'
      )
    ).toBe(
      'postgresql://***:***@ep-cool-rain-123-pooler.ap-southeast-1.aws.neon.tech/neondb?sslmode=require'
    );
    expect(sanitizeDatabaseUri('postgresql://127.0.0.1:5432/uptimegrid')).toBe(
      'postgresql://127.0.0.1:5432/uptimegrid'
    );
  });

  it('extracts database name from PostgreSQL URIs or returns empty when omitted', () => {
    expect(
      extractDbName('postgresql://user:pass@ep-demo.aws.neon.tech/uptimegrid?sslmode=require')
    ).toBe('uptimegrid');
    expect(extractDbName('postgresql://user:pass@ep-demo.aws.neon.tech/')).toBe('');
  });

  it('redacts inline PostgreSQL credentials inside Error messages in logger', () => {
    const err = new Error(
      'connect failed for postgresql://alice:topsecret@ep-demo.aws.neon.tech/uptimegrid'
    );
    const redacted = redactSensitive(err);
    expect(redacted.message).not.toContain('topsecret');
    expect(redacted.message).toContain(
      'postgresql://***:***@ep-demo.aws.neon.tech/uptimegrid'
    );
  });

  it('configures sslmode=require, pgbouncer=true, and connection_limit for Neon pooler URIs without weakening TLS', () => {
    const normalizedPool = normalizePostgresUrl(
      'postgresql://user:pass@ep-demo-pooler.us-east-2.aws.neon.tech/neondb'
    );
    const url = new URL(normalizedPool);
    expect(url.searchParams.get('sslmode')).toBe('require');
    expect(url.searchParams.get('pgbouncer')).toBe('true');
    expect(url.searchParams.get('connection_limit')).toBe('10');

    const normalizedDirect = normalizePostgresUrl(
      'postgresql://user:pass@ep-demo.us-east-2.aws.neon.tech/neondb?sslmode=verify-full'
    );
    const directUrl = new URL(normalizedDirect);
    expect(directUrl.searchParams.get('sslmode')).toBe('verify-full');
    expect(directUrl.searchParams.get('pgbouncer')).toBeNull();
  });

  it('preserves local development PostgreSQL URIs without forcing remote sslmode', () => {
    const local = normalizePostgresUrl('postgresql://postgres:postgres@127.0.0.1:5432/uptimegrid');
    const url = new URL(local);
    expect(url.searchParams.get('sslmode')).toBeNull();
    expect(url.searchParams.get('connection_limit')).toBe('10');
  });
});
