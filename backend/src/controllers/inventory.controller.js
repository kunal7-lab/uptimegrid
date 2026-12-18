import { ERROR_CODES } from '../constants/index.js';
import { importInventoryFromCsv } from '../services/csvImport.service.js';
import {
  confirmInventoryStock,
  createInventoryItem,
  deactivateInventoryItem,
  listInventory,
  updateInventoryItem,
} from '../services/inventory.service.js';
import { AppError } from '../utils/AppError.js';
import { sendSuccess } from '../utils/apiResponse.js';

function getContext(req) {
  return { ipAddress: req.ip, requestId: req.id };
}

export async function getInventory(req, res) {
  const result = await listInventory(req.validatedQuery || req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Inventory records retrieved successfully',
    data: { inventory: result.items },
    meta: { pagination: result.meta },
  });
}

export async function createInventory(req, res) {
  const item = await createInventoryItem(req.user, req.body, getContext(req));
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Inventory record created successfully',
    data: { item },
  });
}

export async function updateInventory(req, res) {
  const item = await updateInventoryItem(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Inventory record updated successfully',
    data: { item },
  });
}

export async function deleteInventory(req, res) {
  const item = await deactivateInventoryItem(req.user, req.params.id, getContext(req));
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Inventory record deactivated successfully',
    data: { item },
  });
}

export async function confirmStock(req, res) {
  const item = await confirmInventoryStock(req.user, req.params.id, req.body, getContext(req));
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Inventory stock confirmed successfully',
    data: { item },
  });
}

export async function importCsv(req, res) {
  if (!req.file || !req.file.buffer) {
    throw new AppError('CSV file upload is required (field name: file)', 400, ERROR_CODES.BAD_REQUEST);
  }

  const mode = req.query.mode || req.body?.mode || 'upsert';
  const result = await importInventoryFromCsv(req.user, req.file.buffer, { mode }, getContext(req));

  return sendSuccess(res, {
    statusCode: 200,
    message: 'CSV inventory import processed',
    data: result,
  });
}
