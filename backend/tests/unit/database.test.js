import { describe, expect, it, vi } from 'vitest';
import {
  configureSrvDnsIfNeeded,
  extractDbName,
  sanitizeMongoUri,
} from '../../src/config/database.js';
import { validateEnv } from '../../src/config/env.js';
import { redactSensitive } from '../../src/utils/logger.js';

describe('database configuration & DNS SRV handling', () => {
  it('masks credentials in MongoDB connection strings without altering host or db', () => {
    expect(
      sanitizeMongoUri('mongodb+srv://alice:s3cr3tPass@cluster0.c4okqzx.mongodb.net/uptimegrid')
    ).toBe('mongodb+srv://***:***@cluster0.c4okqzx.mongodb.net/uptimegrid');
    expect(sanitizeMongoUri('mongodb://127.0.0.1:27017/uptimegrid')).toBe(
      'mongodb://127.0.0.1:27017/uptimegrid'
    );
  });

  it('extracts database name from MongoDB URIs or returns empty when omitted', () => {
    expect(extractDbName('mongodb+srv://user:pass@cluster0.c4okqzx.mongodb.net/uptimegrid?w=majority')).toBe('uptimegrid');
    expect(extractDbName('mongodb+srv://user:pass@cluster0.c4okqzx.mongodb.net/?appName=Cluster0')).toBe('');
  });

  it('redacts inline MongoDB credentials inside Error messages in logger', () => {
    const err = new Error(
      'connect failed for mongodb+srv://alice:topsecret@cluster0.c4okqzx.mongodb.net/uptimegrid'
    );
    const redacted = redactSensitive(err);
    expect(redacted.message).not.toContain('topsecret');
    expect(redacted.message).toContain('mongodb+srv://***:***@cluster0.c4okqzx.mongodb.net/uptimegrid');
  });

  it('skips DNS override for standard non-SRV mongodb:// URIs', async () => {
    const setServers = vi.fn();
    const res = await configureSrvDnsIfNeeded('mongodb://127.0.0.1:27017/uptimegrid', {
      dnsApi: { getServers: () => ['127.0.0.1'], setServers },
      configuredServers: [],
    });
    expect(res).toEqual({ applied: false, reason: 'NOT_SRV_URI' });
    expect(setServers).not.toHaveBeenCalled();
  });

  it('switches in-process DNS to public resolvers when Node defaults to loopback 127.0.0.1', async () => {
    const setServers = vi.fn();
    const res = await configureSrvDnsIfNeeded(
      'mongodb+srv://user:pass@cluster0.c4okqzx.mongodb.net/uptimegrid',
      {
        dnsApi: { getServers: () => ['127.0.0.1'], setServers },
        configuredServers: [],
      }
    );
    expect(res.applied).toBe(true);
    expect(res.reason).toBe('LOOPBACK_DNS_FALLBACK');
    expect(setServers).toHaveBeenCalledWith(['1.1.1.1', '8.8.8.8']);
  });

  it('uses explicit MONGO_DNS_SERVERS when configured', async () => {
    const setServers = vi.fn();
    const config = validateEnv({
      NODE_ENV: 'test',
      MONGO_DNS_SERVERS: '9.9.9.9, 1.1.1.1',
    });
    const res = await configureSrvDnsIfNeeded(
      'mongodb+srv://user:pass@cluster0.c4okqzx.mongodb.net/uptimegrid',
      {
        dnsApi: { getServers: () => ['192.168.1.1'], setServers },
        configuredServers: config.mongoDnsServers,
      }
    );
    expect(res).toEqual({
      applied: true,
      reason: 'CONFIGURED_SERVERS',
      servers: ['9.9.9.9', '1.1.1.1'],
    });
    expect(setServers).toHaveBeenCalledWith(['9.9.9.9', '1.1.1.1']);
  });

  it('falls back to public DNS when SRV lookup fails with ECONNREFUSED', async () => {
    const setServers = vi.fn();
    const resolveSrv = vi.fn().mockRejectedValue(Object.assign(new Error('querySrv ECONNREFUSED'), { code: 'ECONNREFUSED' }));
    const res = await configureSrvDnsIfNeeded(
      'mongodb+srv://user:pass@cluster0.c4okqzx.mongodb.net/uptimegrid',
      {
        dnsApi: { getServers: () => ['192.168.43.1'], setServers },
        dnsResolver: { resolveSrv },
        configuredServers: [],
      }
    );
    expect(res.applied).toBe(true);
    expect(res.reason).toBe('SRV_LOOKUP_FALLBACK');
    expect(setServers).toHaveBeenCalledWith(['1.1.1.1', '8.8.8.8']);
  });
});
