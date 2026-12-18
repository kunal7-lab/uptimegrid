import {
  createSharedResource,
  decideSharedResourceTransfer,
  listSharedResources,
  requestSharedResourceTransfer,
} from '../services/resourceSharing.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

function getContext(req) {
  return {
    ipAddress: req.ip,
    requestId: req.id,
    idempotencyKey: req.headers['idempotency-key'] || undefined,
  };
}

export async function listResources(req, res) {
  const result = await listSharedResources(req.validatedQuery || req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Shared industrial resources retrieved successfully',
    data: { resources: result.items },
    meta: { pagination: result.meta },
  });
}

export async function createResource(req, res) {
  const resource = await createSharedResource(req.user, req.body, getContext(req));
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Shared industrial resource listed successfully',
    data: { resource },
  });
}

export async function requestResource(req, res) {
  const result = await requestSharedResourceTransfer(
    req.user,
    req.params.id,
    req.body,
    getContext(req)
  );
  return sendSuccess(res, {
    statusCode: result.idempotentReplay ? 200 : 201,
    message: result.idempotentReplay
      ? 'Resource transfer request returned idempotently'
      : 'Resource transfer request submitted',
    data: {
      transfer: result.transfer,
      reservation: result.reservation,
    },
    meta: { idempotentReplay: result.idempotentReplay },
  });
}

export async function decideTransfer(req, res) {
  const result = await decideSharedResourceTransfer(
    req.user,
    req.params.transferId,
    req.body,
    getContext(req)
  );
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Resource transfer decision recorded',
    data: result,
  });
}
