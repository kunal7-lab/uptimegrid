import { Router } from 'express';
import healthRoutes from './health.routes.js';
import authRoutes from './auth.routes.js';
import organizationRoutes from './organization.routes.js';
import supplierRoutes from './supplier.routes.js';

export function createApiRouter() {
  const router = Router();
  router.use(healthRoutes);
  router.use('/auth', authRoutes);
  router.use('/organizations', organizationRoutes);
  router.use('/suppliers', supplierRoutes);
  return router;
}
