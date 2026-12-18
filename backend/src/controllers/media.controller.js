import { removeIndustrialImage, uploadIndustrialImage } from '../services/cloudinary.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

function getContext(req) {
  return {
    ipAddress: req.ip,
    requestId: req.id,
  };
}

export async function uploadImage(req, res) {
  const result = await uploadIndustrialImage(req.user, req.file, req.body, getContext(req));
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Image uploaded and optimized successfully',
    data: result,
  });
}

export async function deleteImage(req, res) {
  const result = await removeIndustrialImage(req.user, req.body, getContext(req));
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Image removed successfully',
    data: result,
  });
}
