import { Router } from 'express';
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
  router.use('/auth', authRoutes);
  router.use('/organizations', organizationRoutes);
  router.use('/suppliers', supplierRoutes);
  router.use('/parts', partRoutes);
  router.use('/inventory', inventoryRoutes);
  router.use('/search', searchRoutes);
  router.use('/requests', emergencyRoutes);
  router.use('/reservations', reservationRoutes);
  router.use('/resources', resourceSharingRoutes);
  router.use('/notifications', notificationRoutes);
  router.use('/analytics', analyticsRoutes);
  router.use('/media', mediaRoutes);
  return router;
}
