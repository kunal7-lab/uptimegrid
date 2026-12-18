import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/database.js';
import { startReservationExpiryJob, stopReservationExpiryJob } from './jobs/reservationExpiry.job.js';
import { initializeSocketServer } from './sockets/index.js';
import { logger } from './utils/logger.js';

let serverInstance = null;
let ioInstance = null;

export async function startServer() {
  const app = createApp();
  const server = http.createServer(app);
  serverInstance = server;
  ioInstance = initializeSocketServer(server);

  try {
    await connectDatabase();
  } catch (err) {
    logger.error('Failed to connect to PostgreSQL during startup', { error: err });
    if (env.isProduction) {
      process.exit(1);
    }
  }

  startReservationExpiryJob();

  await new Promise((resolve) => {
    server.listen(env.PORT, () => {
      logger.info('UPTIMEGRID backend server listening', {
        port: env.PORT,
        environment: env.NODE_ENV,
        apiVersion: env.API_VERSION,
      });
      resolve();
    });
  });

  return server;
}

async function shutdown(signal) {
  logger.info('Received shutdown signal, closing server gracefully', { signal });

  const forceTimer = setTimeout(() => {
    logger.error('Graceful shutdown timed out; forcing exit');
    process.exit(1);
  }, 10000);
  forceTimer.unref();

  try {
    stopReservationExpiryJob();
    if (ioInstance) {
      ioInstance.close();
    }
    if (serverInstance) {
      await new Promise((resolve) => serverInstance.close(resolve));
    }
    await disconnectDatabase();
    clearTimeout(forceTimer);
    logger.info('Server shutdown complete');
    process.exit(0);
  } catch (err) {
    logger.error('Error during shutdown', { error: err });
    process.exit(1);
  }
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

if (process.env.NODE_ENV !== 'test') {
  startServer();
}
