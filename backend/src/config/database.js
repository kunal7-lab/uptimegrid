import { PrismaClient } from '@prisma/client';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

let prismaInstance = null;
let isDbConnected = false;

export function sanitizeDatabaseUri(uri = '') {
  return String(uri).replace(
    /(postgres(?:ql)?:\/\/)([^:\s/@]+):([^@\s]+)@/gi,
    '$1***:***@'
  );
}

export function extractDbName(uri = '') {
  const withoutScheme = String(uri).replace(/^postgres(?:ql)?:\/\//i, '');
  const atIdx = withoutScheme.lastIndexOf('@');
  const hostAndPath = atIdx !== -1 ? withoutScheme.slice(atIdx + 1) : withoutScheme;
  const slashIdx = hostAndPath.indexOf('/');
  if (slashIdx === -1) return '';
  return hostAndPath.slice(slashIdx + 1).split('?')[0].trim();
}

/**
 * Normalizes Neon / Render PostgreSQL URLs for connection pooling and TLS without weakening SSL.
 */
export function normalizePostgresUrl(rawUrl = '') {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const hostname = parsed.hostname.toLowerCase();
    const isLocalHost = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';

    if (!isLocalHost && !parsed.searchParams.has('sslmode')) {
      parsed.searchParams.set('sslmode', 'require');
    }
    if (hostname.includes('-pooler.') && !parsed.searchParams.has('pgbouncer')) {
      parsed.searchParams.set('pgbouncer', 'true');
    }
    if (!parsed.searchParams.has('connection_limit')) {
      parsed.searchParams.set('connection_limit', '10');
    }
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

export function createPrismaClient(datasourceUrl = env.DATABASE_URL) {
  const normalizedUrl = normalizePostgresUrl(datasourceUrl);
  const options = {
    log: env.LOG_LEVEL === 'debug' ? ['warn', 'error'] : ['error'],
  };
  if (normalizedUrl) {
    options.datasources = { db: { url: normalizedUrl } };
  }
  return new PrismaClient(options);
}

export const prisma = createPrismaClient();
prismaInstance = prisma;

function classifyPostgresError(err) {
  const msg = String(err?.message || '');
  const code = String(err?.code || '');
  if (code === 'P1000' || /password authentication failed|28P01/i.test(msg)) {
    return 'PostgreSQL authentication failed. Verify DATABASE_URL username and password in Neon Console.';
  }
  if (code === 'P1001' || code === 'P1002' || /Can't reach database server|ECONNREFUSED|ETIMEDOUT/i.test(msg)) {
    return 'Unable to reach PostgreSQL host. Verify Neon endpoint URL, TLS (sslmode=require), and network connectivity.';
  }
  if (code === 'P1003' || /database .* does not exist|3D000/i.test(msg)) {
    return 'Target PostgreSQL database does not exist. Verify the database name in DATABASE_URL.';
  }
  return null;
}

export async function connectDatabase(uri = env.DATABASE_URL) {
  if (!uri) {
    logger.warn('DATABASE_URL is not configured; PostgreSQL connection skipped');
    isDbConnected = false;
    return { connected: false, reason: 'DATABASE_URL_MISSING' };
  }

  if (isDbConnected) {
    return { connected: true, alreadyConnected: true };
  }

  try {
    await prismaInstance.$connect();
    await prismaInstance.$queryRaw`SELECT 1`;
    isDbConnected = true;

    logger.info('Connected to PostgreSQL via Prisma', {
      database: extractDbName(uri) || 'neondb',
      pooled: normalizePostgresUrl(uri).includes('pgbouncer=true'),
      transactionsSupported: true,
    });
    return { connected: true, transactionsSupported: true };
  } catch (err) {
    isDbConnected = false;
    const diagnosis = classifyPostgresError(err);
    if (diagnosis) {
      logger.error('PostgreSQL connection diagnostic', {
        uri: sanitizeDatabaseUri(uri),
        diagnosis,
        error: err,
      });
    }
    throw err;
  }
}

export async function disconnectDatabase() {
  if (prismaInstance) {
    await prismaInstance.$disconnect();
    if (isDbConnected) {
      logger.info('Disconnected from PostgreSQL');
    }
    isDbConnected = false;
  }
}

export function getDatabaseStatus() {
  return {
    connected: isDbConnected,
    state: isDbConnected ? 'connected' : 'disconnected',
    provider: 'postgresql',
    transactionsSupported: true,
  };
}

export function isTransactionSupported() {
  return true;
}

export async function runInTransaction(work) {
  return prismaInstance.$transaction(
    async (tx) => work(tx),
    {
      maxWait: 5000,
      timeout: 15000,
    }
  );
}
