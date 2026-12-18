import { Router } from 'express';
import * as resourceSharingController from '../controllers/resourceSharing.controller.js';
import { authenticate, requireOrganization } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema, objectIdSchema } from '../validators/common.validator.js';
import {
  createSharedResourceSchema,
  decideSharedResourceSchema,
  listSharedResourcesQuerySchema,
  requestSharedResourceSchema,
} from '../validators/resourceSharing.validator.js';
import { z } from 'zod';

const router = Router();

router.get(
  '/',
  validate({ query: listSharedResourcesQuerySchema }),
  resourceSharingController.listResources
);

router.post(
  '/',
  authenticate,
  requireOrganization,
  validate({ body: createSharedResourceSchema }),
  resourceSharingController.createResource
);

router.post(
  '/:id/request',
  authenticate,
  requireOrganization,
  validate({ params: idParamSchema, body: requestSharedResourceSchema }),
  resourceSharingController.requestResource
);

router.patch(
  '/transfers/:transferId/decide',
  authenticate,
  requireOrganization,
  validate({
    params: z.object({ transferId: objectIdSchema }),
    body: decideSharedResourceSchema,
  }),
  resourceSharingController.decideTransfer
);

export default router;
