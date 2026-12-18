import { Router } from 'express';
import * as analyticsController from '../controllers/analytics.controller.js';
import { authenticate } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import {
  analyticsDateRangeQuerySchema,
  calculateDowntimeSchema,
} from '../validators/analytics.validator.js';

const router = Router();

router.use(authenticate);

router.get(
  '/overview',
  validate({ query: analyticsDateRangeQuerySchema }),
  analyticsController.overview
);

router.get(
  '/suppliers',
  validate({ query: analyticsDateRangeQuerySchema }),
  analyticsController.suppliers
);

router.get('/inventory', analyticsController.inventory);

router.get(
  '/downtime',
  validate({ query: analyticsDateRangeQuerySchema }),
  analyticsController.downtime
);

router.post(
  '/downtime/calculate',
  validate({ body: calculateDowntimeSchema }),
  analyticsController.calculateDowntime
);

export default router;
