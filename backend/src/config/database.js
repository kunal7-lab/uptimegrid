import dns from 'node:dns';
import dnsPromises from 'node:dns/promises';
import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

const DEFAULT_FALLBACK_DNS_SERVERS = ['1.1.1.1', '8.8.8.8'];
const LOOPBACK_DNS_HOSTS = new Set(['127.0.0.1', '::1', 'localhost']);

let transactionSupport = Boolean(env.MONGO_SUPPORTS_TRANSACTIONS);

export function sanitizeMongoUri(uri = '') {
  return String(uri).replace(
    /(mongodb(?:\+srv)?:\/\/)([^:\s/@]+):([^@\s]+)@/gi,
    '$1***:***@'
  );
}

function extractSrvHost(uri = '') {
  const withoutScheme = String(uri).replace(/^mongodb\+srv:\/\//i, '');
  const atIdx = withoutScheme.lastIndexOf('@');
  const hostAndPath = atIdx !== -1 ? withoutScheme.slice(atIdx + 1) : withoutScheme;
  return hostAndPath.split('/')[0].split('?')[0].trim();
}

export function extractDbName(uri = '') {
  const withoutScheme = String(uri).replace(/^mongodb(?:\+srv)?:\/\//i, '');
  const atIdx = withoutScheme.lastIndexOf('@');
  const hostAndPath = atIdx !== -1 ? withoutScheme.slice(atIdx + 1) : withoutScheme;
  const slashIdx = hostAndPath.indexOf('/');
  if (slashIdx === -1) return '';
  const pathPart = hostAndPath.slice(slashIdx + 1).split('?')[0].trim();
  return pathPart;
}

export async function configureSrvDnsIfNeeded(
  uri,
  {
    dnsApi = dns,
    dnsResolver = dnsPromises,
    configuredServers = env.mongoDnsServers,
  } = {}
) {
  if (!uri || !/^mongodb\+srv:\/\//i.test(uri)) {
    return { applied: false, reason: 'NOT_SRV_URI' };
  }

  if (Array.isArray(configuredServers) && configuredServers.length > 0) {
    dnsApi.setServers(configuredServers);
    logger.info('Configured custom DNS servers for MongoDB SRV resolution', {
      servers: configuredServers,
    });
    return { applied: true, reason: 'CONFIGURED_SERVERS', servers: configuredServers };
  }

  const currentServers = dnsApi.getServers ? dnsApi.getServers() : [];
  const onlyLoopbackServers =
    currentServers.length === 0 ||
    currentServers.every((server) => LOOPBACK_DNS_HOSTS.has(server));

  if (onlyLoopbackServers) {
    dnsApi.setServers(DEFAULT_FALLBACK_DNS_SERVERS);
    logger.debug('Node DNS resolver had loopback-only servers; using in-process DNS fallback for SRV lookup', {
      previousServers: currentServers,
      fallbackServers: DEFAULT_FALLBACK_DNS_SERVERS,
    });
    return { applied: true, reason: 'LOOPBACK_DNS_FALLBACK', servers: DEFAULT_FALLBACK_DNS_SERVERS };
  }

  const srvHost = extractSrvHost(uri);
  if (!srvHost) {
    return { applied: false, reason: 'NO_SRV_HOST' };
  }

  try {
    await dnsResolver.resolveSrv(`_mongodb._tcp.${srvHost}`);
    return { applied: false, reason: 'SYSTEM_DNS_OK', servers: currentServers };
  } catch (err) {
    if (err?.code === 'ECONNREFUSED' || err?.code === 'ETIMEOUT') {
      dnsApi.setServers(DEFAULT_FALLBACK_DNS_SERVERS);
      logger.debug('Default Node DNS SRV lookup failed; switched in-process DNS to public resolvers', {
        code: err.code,
        previousServers: currentServers,
        fallbackServers: DEFAULT_FALLBACK_DNS_SERVERS,
      });
      return { applied: true, reason: 'SRV_LOOKUP_FALLBACK', servers: DEFAULT_FALLBACK_DNS_SERVERS };
    }
    return { applied: false, reason: err?.code || 'SRV_CHECK_FAILED' };
  }
}

function collectErrorText(err) {
  const parts = [err?.code, err?.message];
  const servers = err?.reason?.servers;
  if (servers && typeof servers.values === 'function') {
    for (const desc of servers.values()) {
      parts.push(desc?.error?.code, desc?.error?.message, desc?.error?.cause?.code, desc?.error?.cause?.message);
    }
  }
  return parts.filter(Boolean).join(' | ');
}

function classifyMongoConnectionError(err) {
  const message = collectErrorText(err);
  if (
    err?.code === 'ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR' ||
    /tlsv1 alert internal error|SSL alert number 80|IP that isn't whitelisted/i.test(message)
  ) {
    return 'TLS handshake rejected by MongoDB Atlas proxy (SSL alert 80). Verify that your current public egress IP is in the Atlas Network Access allowlist, Cluster0 is active (not paused), and port 27017 TLS is not intercepted.';
  }
  if (/querySrv\s+(ECONNREFUSED|ETIMEOUT|ENOTFOUND)/i.test(message)) {
    return 'DNS SRV resolution failed for mongodb+srv:// host. Set MONGO_DNS_SERVERS=1.1.1.1,8.8.8.8 or verify network DNS access.';
  }
  if (/Authentication failed/i.test(message)) {
    return 'MongoDB authentication failed. Verify username, password URL-encoding, and authSource in MONGODB_URI.';
  }
  return null;
}

export async function connectDatabase(uri = env.MONGODB_URI) {
  if (!uri) {
    logger.warn('MONGODB_URI is not configured; database connection skipped');
    return { connected: false, reason: 'MONGODB_URI_MISSING' };
  }

  if (mongoose.connection.readyState === 1) {
    return { connected: true, alreadyConnected: true };
  }

  mongoose.set('strictQuery', true);

  const isSrv = /^mongodb\+srv:\/\//i.test(uri);
  const explicitDbName = extractDbName(uri);
  await configureSrvDnsIfNeeded(uri);

  try {
    await mongoose.connect(uri, {
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      ...(explicitDbName ? {} : { dbName: 'uptimegrid' }),
      ...(isSrv ? { family: 4 } : {}),
    });
  } catch (err) {
    const diagnosis = classifyMongoConnectionError(err);
    if (diagnosis) {
      logger.error('MongoDB connection diagnostic', {
        uri: sanitizeMongoUri(uri),
        diagnosis,
        error: err,
      });
    }
    throw err;
  }

  // Detect replica set capability if not explicitly forced in env
  if (!env.MONGO_SUPPORTS_TRANSACTIONS) {
    try {
      const admin = mongoose.connection.db.admin();
      const hello = await admin.command({ hello: 1 });
      transactionSupport = Boolean(hello?.setName || hello?.msg === 'isdbgrid');
    } catch {
      transactionSupport = false;
    }
  }

  logger.info('Connected to MongoDB', {
    host: mongoose.connection.host,
    dbName: mongoose.connection.name,
    transactionsSupported: transactionSupport,
  });

  return { connected: true, transactionsSupported: transactionSupport };
}

export async function disconnectDatabase() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
    logger.info('Disconnected from MongoDB');
  }
}

export function getDatabaseStatus() {
  const readyStateMap = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };
  const readyState = mongoose.connection.readyState;
  return {
    connected: readyState === 1,
    state: readyStateMap[readyState] || 'unknown',
    transactionsSupported: transactionSupport,
  };
}

export function isReplicaSetSupported() {
  return transactionSupport;
}

export async function runInTransaction(work) {
  if (!isReplicaSetSupported()) {
    return work(null);
  }
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
}
