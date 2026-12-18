import {
  getAnalyticsOverview,
  getDowntimeAnalytics,
  getInventoryAnalytics,
  getSupplierAnalytics,
} from '../services/analytics.service.js';
import { calculateDowntimeImpact } from '../services/downtime.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function overview(req, res) {
  const data = await getAnalyticsOverview(req.user, req.validatedQuery || req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Overview analytics retrieved successfully',
    data,
  });
}

export async function suppliers(req, res) {
  const data = await getSupplierAnalytics(req.user, req.validatedQuery || req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Supplier analytics retrieved successfully',
    data,
  });
}

export async function inventory(req, res) {
  const data = await getInventoryAnalytics(req.user);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Inventory analytics retrieved successfully',
    data,
  });
}

export async function downtime(req, res) {
  const data = await getDowntimeAnalytics(req.user, req.validatedQuery || req.query);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Downtime analytics retrieved successfully',
    data,
  });
}

export async function calculateDowntime(req, res) {
  const result = calculateDowntimeImpact(req.body);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Estimated downtime impact calculated',
    data: result,
  });
}
