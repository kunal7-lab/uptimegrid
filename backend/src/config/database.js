import mongoose from 'mongoose';
import { env } from './env.js';
import { logger } from '../utils/logger.js';

let transactionSupport = Boolean(env.MONGO_SUPPORTS_TRANSACTIONS);

export async function connectDatabase(uri = env.MONGODB_URI) {
  if (!uri) {
    logger.warn('MONGODB_URI is not configured; database connection skipped');
    return { connected: false, reason: 'MONGODB_URI_MISSING' };
  }

  if (mongoose.connection.readyState === 1) {
    return { connected: true, alreadyConnected: true };
  }

  mongoose.set('strictQuery', true);

  await mongoose.connect(uri, {
    maxPoolSize: 10,
    serverSelectionTimeoutMS: 5000,
    socketTimeoutMS: 45000,
  });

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
