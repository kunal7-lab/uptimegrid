import { Router } from 'express';
import * as supplierController from '../controllers/supplier.controller.js';
import { authenticate, authorize, requireOrganization } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { ROLES } from '../constants/index.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  createSupplierSchema,
  listSuppliersQuerySchema,
  updateSupplierSchema,
} from '../validators/supplier.validator.js';

const router = Router();

router.get('/', validate({ query: listSuppliersQuerySchema }), supplierController.getSuppliers);
router.get('/:id', validate({ params: idParamSchema }), supplierController.getSupplier);

router.post(
  '/',
  authenticate,
  requireOrganization,
  authorize(ROLES.SUPPLIER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR),
  validate({ body: createSupplierSchema }),
  supplierController.createSupplier
);

router.patch(
  '/:id',
  authenticate,
  authorize(ROLES.SUPPLIER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR),
  validate({ params: idParamSchema, body: updateSupplierSchema }),
  supplierController.updateSupplier
);

export default router;
