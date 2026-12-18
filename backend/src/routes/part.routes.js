import { Router } from 'express';
import * as partController from '../controllers/part.controller.js';
import { authenticate, authorize } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { ROLES } from '../constants/index.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  createPartSchema,
  listPartsQuerySchema,
  updatePartSchema,
} from '../validators/inventory.validator.js';

const router = Router();

router.get('/', validate({ query: listPartsQuerySchema }), partController.getParts);
router.get('/:id', validate({ params: idParamSchema }), partController.getPart);

router.post(
  '/',
  authenticate,
  authorize(
    ROLES.SUPPLIER,
    ROLES.WAREHOUSE_MANAGER,
    ROLES.MAINTENANCE_ENGINEER,
    ROLES.ADMINISTRATOR
  ),
  validate({ body: createPartSchema }),
  partController.createPart
);

router.patch(
  '/:id',
  authenticate,
  authorize(ROLES.SUPPLIER, ROLES.WAREHOUSE_MANAGER, ROLES.ADMINISTRATOR),
  validate({ params: idParamSchema, body: updatePartSchema }),
  partController.updatePart
);

export default router;
