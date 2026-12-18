import { Router } from 'express';
import * as reservationController from '../controllers/reservation.controller.js';
import { authenticate, requireOrganization } from '../middlewares/auth.js';
import { validate } from '../middlewares/validate.js';
import { idParamSchema } from '../validators/common.validator.js';
import {
  cancelReservationSchema,
  createReservationSchema,
  listReservationsQuerySchema,
} from '../validators/reservation.validator.js';

const router = Router();

router.use(authenticate, requireOrganization);

router.get(
  '/',
  validate({ query: listReservationsQuerySchema }),
  reservationController.list
);

router.get(
  '/:id',
  validate({ params: idParamSchema }),
  reservationController.getById
);

router.post(
  '/',
  validate({ body: createReservationSchema }),
  reservationController.create
);

router.post(
  '/:id/cancel',
  validate({ params: idParamSchema, body: cancelReservationSchema }),
  reservationController.cancel
);

router.post(
  '/:id/fulfill',
  validate({ params: idParamSchema }),
  reservationController.fulfill
);

export default router;
