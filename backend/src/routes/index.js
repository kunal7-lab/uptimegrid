import { Router } from 'express';
import { requireDatabaseReady } from '../middlewares/databaseReady.js';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import organizationRoutes from './organization.routes.js';
import supplierRoutes from './supplier.routes.js';
import partRoutes from './part.routes.js';
import inventoryRoutes from './inventory.routes.js';
import searchRoutes from './search.routes.js';
import emergencyRoutes from './emergency.routes.js';
import reservationRoutes from './reservation.routes.js';
import resourceSharingRoutes from './resourceSharing.routes.js';
import notificationRoutes from './notification.routes.js';
import analyticsRoutes from './analytics.routes.js';
import mediaRoutes from './media.routes.js';

export function createApiRouter() {
  const router = Router();
  router.use(healthRoutes);
  router.use('/auth', requireDatabaseReady, authRoutes);
  router.use('/organizations', requireDatabaseReady, organizationRoutes);
  router.use('/suppliers', requireDatabaseReady, supplierRoutes);
  router.use('/parts', requireDatabaseReady, partRoutes);
  router.use('/inventory', requireDatabaseReady, inventoryRoutes);
  router.use('/search', searchRoutes);
  router.use('/requests', requireDatabaseReady, emergencyRoutes);
  router.use('/reservations', requireDatabaseReady, reservationRoutes);
  router.use('/resources', requireDatabaseReady, resourceSharingRoutes);
  router.use('/notifications', requireDatabaseReady, notificationRoutes);
  router.use('/analytics', requireDatabaseReady, analyticsRoutes);
  router.use('/media', requireDatabaseReady, mediaRoutes);
  return router;
}
