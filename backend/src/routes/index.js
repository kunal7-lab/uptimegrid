import { Router } from 'express';
import healthRoutes from './health.routes.js';

export function createApiRouter() {
  const router = Router();
  router.use(healthRoutes);
  return router;
}
