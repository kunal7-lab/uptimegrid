import {
  createSparePart,
  getSparePartById,
  listSpareParts,
  updateSparePart,
} from '../services/part.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

function getContext(req) {
  return { ipAddress: req.ip, requestId: req.id };
}

export async function getParts(req, res) {
  const result = await listSpareParts(req.validatedQuery || req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Spare parts retrieved successfully',
    data: { parts: result.items },
    meta: { pagination: result.meta },
  });
}

export async function getPart(req, res) {
  const part = await getSparePartById(req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Spare part retrieved successfully',
    data: { part },
  });
}

export async function createPart(req, res) {
  const part = await createSparePart(req.user, req.body, getContext(req));
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Spare part created successfully',
    data: { part },
  });
}

export async function updatePart(req, res) {
  const part = await updateSparePart(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Spare part updated successfully',
    data: { part },
  });
}
