import { Router } from 'express';
import * as mediaController from '../controllers/media.controller.js';
import { authenticate, requireOrganization } from '../middlewares/auth.js';
import { uploadRateLimiter } from '../middlewares/rateLimiter.js';
import { uploadImageMiddleware } from '../middlewares/upload.js';
import { validate } from '../middlewares/validate.js';
import { deleteMediaBodySchema, uploadMediaBodySchema } from '../validators/media.validator.js';

const router = Router();

router.use(authenticate, requireOrganization, uploadRateLimiter);

router.post(
  '/upload',
  uploadImageMiddleware.single('image'),
  validate({ body: uploadMediaBodySchema }),
  mediaController.uploadImage
);

router.delete(
  '/',
  validate({ body: deleteMediaBodySchema }),
  mediaController.deleteImage
);

export default router;
