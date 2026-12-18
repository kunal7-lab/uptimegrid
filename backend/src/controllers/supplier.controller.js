import {
  createSupplierProfile,
  getSupplierById,
  listSuppliers,
  updateSupplierProfile,
} from '../services/supplier.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

function getContext(req) {
  return { ipAddress: req.ip, requestId: req.id };
}

export async function getSuppliers(req, res) {
  const result = await listSuppliers(req.validatedQuery || req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Suppliers retrieved successfully',
    data: { suppliers: result.items },
    meta: { pagination: result.meta },
  });
}

export async function getSupplier(req, res) {
  const supplier = await getSupplierById(req.params.id);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Supplier retrieved successfully',
    data: { supplier },
  });
}

export async function createSupplier(req, res) {
  const supplier = await createSupplierProfile(req.user, req.body, getContext(req));
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Supplier profile created successfully',
    data: { supplier },
  });
}

export async function updateSupplier(req, res) {
  const supplier = await updateSupplierProfile(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Supplier profile updated successfully',
    data: { supplier },
  });
}
