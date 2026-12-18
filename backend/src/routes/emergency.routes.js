import { Router } from 'express';
import * as emergencyController from '../controllers/emergency.controller.js';
import { authenticate, authorize, requireOrganization } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { ROLES } from '../constants/index.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  acceptQuotationSchema,
  cancelEmergencyRequestSchema,
  createEmergencyRequestSchema,
  listEmergencyRequestsQuerySchema,
  supplierResponseSchema,
  updateEmergencyStatusSchema,
} from '../validators/emergency.validator.js';

const router = Router();

router.use(authenticate);

router.post(
  '/',
  requireOrganization,
  authorize(
    ROLES.MAINTENANCE_ENGINEER,
    ROLES.WAREHOUSE_MANAGER,
    ROLES.ADMINISTRATOR
  ),
  validate({ body: createEmergencyRequestSchema }),
  emergencyController.createRequest
);

router.get(
  '/',
  requireOrganization,
  validate({ query: listEmergencyRequestsQuerySchema }),
  emergencyController.listRequests
);

router.get(
  '/:id',
  requireOrganization,
  validate({ params: idParamSchema }),
  emergencyController.getRequest
);

router.post(
  '/:id/respond',
  requireOrganization,
  authorize(ROLES.SUPPLIER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR),
  validate({ params: idParamSchema, body: supplierResponseSchema }),
  emergencyController.respondToRequest
);

router.post(
  '/:id/accept',
  requireOrganization,
  authorize(
    ROLES.MAINTENANCE_ENGINEER,
    ROLES.WAREHOUSE_MANAGER,
    ROLES.ADMINISTRATOR
  ),
  validate({ params: idParamSchema, body: acceptQuotationSchema }),
  emergencyController.acceptResponse
);

router.post(
  '/:id/cancel',
  requireOrganization,
  validate({ params: idParamSchema, body: cancelEmergencyRequestSchema }),
  emergencyController.cancelRequest
);

router.patch(
  '/:id/status',
  requireOrganization,
  validate({ params: idParamSchema, body: updateEmergencyStatusSchema }),
  emergencyController.updateStatus
);

export default router;
