import {
  acceptSupplierResponse,
  cancelEmergencyRequest,
  createEmergencyRequest,
  getEmergencyRequestById,
  listEmergencyRequests,
  submitSupplierResponse,
  updateEmergencyRequestStatus,
} from '../services/emergency.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

function getContext(req) {
  return {
    ipAddress: req.ip,
    requestId: req.id,
    idempotencyKey: req.headers['idempotency-key'] || undefined,
  };
}

export async function createRequest(req, res) {
  const result = await createEmergencyRequest(req.user, req.body, getContext(req));
  return sendSuccess(res, {
    statusCode: result.idempotentReplay ? 200 : 201,
    message: result.idempotentReplay
      ? 'Emergency request already exists for this idempotency key'
      : 'Emergency request created and matching suppliers notified',
    data: {
      request: result.request,
      discoveredMatches: result.discoveredMatches,
    },
    meta: { idempotentReplay: result.idempotentReplay },
  });
}

export async function listRequests(req, res) {
  const result = await listEmergencyRequests(req.user, req.validatedQuery || req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Emergency requests retrieved successfully',
    data: { requests: result.items },
    meta: { pagination: result.meta },
  });
}

export async function getRequest(req, res) {
  const data = await getEmergencyRequestById(req.user, req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Emergency request retrieved successfully',
    data,
  });
}

export async function respondToRequest(req, res) {
  const response = await submitSupplierResponse(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Supplier quotation submitted successfully',
    data: { response },
  });
}

export async function acceptResponse(req, res) {
  const result = await acceptSupplierResponse(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, {
    statusCode: 200,
    message: result.idempotentReplay
      ? 'Quotation already accepted'
      : 'Supplier quotation accepted and stock reserved',
    data: {
      request: result.request,
      reservation: result.reservation,
    },
    meta: { idempotentReplay: result.idempotentReplay },
  });
}

export async function cancelRequest(req, res) {
  const request = await cancelEmergencyRequest(
    req.user,
    req.params.id,
    req.body?.reason,
    getContext(req)
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Emergency request cancelled successfully',
    data: { request },
  });
}

export async function updateStatus(req, res) {
  const request = await updateEmergencyRequestStatus(
    req.user,
    req.params.id,
    req.body,
    getContext(req)
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Emergency request status updated successfully',
    data: { request },
  });
}
