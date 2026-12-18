import { Router } from 'express';
import * as organizationController from '../controllers/organization.controller.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { ROLES } from '../constants/index.js';
import {
  createOrganizationSchema,
  updateOrganizationSchema,
} from '../validators/organization.validator.js';

const router = Router();

router.use(authenticate);

router.post(
  '/',
  validate({ body: createOrganizationSchema }),
  organizationController.createOrganization
);
router.get('/me', organizationController.getMyOrganization);
router.patch(
  '/me',
  authorize(
    ROLES.ADMINISTRATOR,
    ROLES.SUPPLIER,
    ROLES.WAREHOUSE_MANAGER,
    ROLES.MAINTENANCE_ENGINEER
  ),
  validate({ body: updateOrganizationSchema }),
  organizationController.updateMyOrganization
);

export default router;
