import {
  createOrganizationForUser,
  getOrganizationForUser,
  updateOrganizationForUser,
} from '../services/organization.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

function getContext(req) {
  return { ipAddress: req.ip, requestId: req.id };
}

export async function createOrganization(req, res) {
  const organization = await createOrganizationForUser(req.user, req.body, getContext(req));
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Organization created successfully',
    data: { organization },
  });
}

export async function getMyOrganization(req, res) {
  const organization = await getOrganizationForUser(req.user);
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Organization retrieved successfully',
    data: { organization },
  });
}

export async function updateMyOrganization(req, res) {
  const organization = await updateOrganizationForUser(req.user, req.body, getContext(req));
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Organization updated successfully',
    data: { organization },
  });
}
