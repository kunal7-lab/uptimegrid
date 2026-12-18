import { getDatabaseStatus } from '../config/database.js';
import { expireStaleReservations } from '../services/reservation.service.js';
import { logger } from '../utils/logger.js';

let intervalHandle = null;

export function startReservationExpiryJob(intervalMs = 60_000) {
  if (intervalHandle) return intervalHandle;

  intervalHandle = setInterval(async () => {
    if (!getDatabaseStatus().connected) return;
    try {
      const { expiredCount } = await expireStaleReservations();
      if (expiredCount > 0) {
        logger.info('Expired stale inventory reservations', { expiredCount });
      }
    } catch (err) {
      logger.warn('Reservation expiry job failed', { error: err?.message });
    }
  }, intervalMs);

  intervalHandle.unref?.();
  return intervalHandle;
}

export function stopReservationExpiryJob() {
  if (intervalHandle) {
    clearInterval(intervalHandle);
    intervalHandle = null;
  }
}
