import { Router } from 'express';
import * as inventoryController from '../controllers/inventory.controller.js';
import { authenticate, authorize, requireOrganization } from '../middlewares/auth.js';
import { uploadCsvMiddleware } from '../middlewares/upload.js';
import { validate } from '../middlewares/validate.js';
import { ROLES } from '../constants/index.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  confirmStockSchema,
  createInventorySchema,
  listInventoryQuerySchema,
  updateInventorySchema,
} from '../validators/inventory.validator.js';

const router = Router();

router.get('/', validate({ query: listInventoryQuerySchema }), inventoryController.getInventory);

router.post(
  '/import',
  authenticate,
  requireOrganization,
  authorize(ROLES.SUPPLIER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR),
  uploadCsvMiddleware.single('file'),
  inventoryController.importCsv
);

router.post(
  '/',
  authenticate,
  requireOrganization,
  authorize(ROLES.SUPPLIER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR),
  validate({ body: createInventorySchema }),
  inventoryController.createInventory
);

router.patch(
  '/:id',
  authenticate,
  requireOrganization,
  authorize(ROLES.SUPPLIER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR),
  validate({ params: idParamSchema, body: updateInventorySchema }),
  inventoryController.updateInventory
);

router.delete(
  '/:id',
  authenticate,
  requireOrganization,
  authorize(ROLES.SUPPLIER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR),
  validate({ params: idParamSchema }),
  inventoryController.deleteInventory
);

router.post(
  '/:id/confirm',
  authenticate,
  requireOrganization,
  authorize(ROLES.SUPPLIER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR),
  validate({ params: idParamSchema, body: confirmStockSchema }),
  inventoryController.confirmStock
);

export default router;
