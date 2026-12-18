import {
  cancelReservation,
  createReservation,
  fulfillReservation,
  getReservationById,
  listReservations,
} from '../services/reservation.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

function getContext(req) {
  return {
    ipAddress: req.ip,
    requestId: req.id,
    idempotencyKey: req.headers['idempotency-key'] || undefined,
  };
}

export async function list(req, res) {
  const result = await listReservations(req.user, req.validatedQuery || req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Reservations retrieved successfully',
    data: { reservations: result.items },
    meta: { pagination: result.meta },
  });
}

export async function getById(req, res) {
  const reservation = await getReservationById(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Reservation retrieved successfully',
    data: { reservation },
  });
}

export async function create(req, res) {
  const result = await createReservation(req.user, req.body, getContext(req));
  return sendSuccess(res, {
    statusCode: result.idempotentReplay ? 200 : 201,
    message: result.idempotentReplay
      ? 'Reservation returned idempotently'
      : 'Stock reserved successfully',
    data: { reservation: result.reservation },
    meta: { idempotentReplay: result.idempotentReplay },
  });
}

export async function cancel(req, res) {
  const reservation = await cancelReservation(
    req.user,
    req.params.id,
    req.body?.reason,
    getContext(req)
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Reservation cancelled and stock released',
    data: { reservation },
  });
}

export async function fulfill(req, res) {
  const reservation = await fulfillReservation(req.user, req.params.id, getContext(req));
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Reservation fulfilled successfully',
    data: { reservation },
  });
}
