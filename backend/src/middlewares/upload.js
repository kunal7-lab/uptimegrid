import path from 'node:path';
import multer from 'multer';
import { ERROR_CODES } from '../constants/index.js';
import { AppError } from '../utils/AppError.js';
import {
  ALLOWED_IMAGE_EXTENSIONS,
  ALLOWED_IMAGE_MIME_TYPES,
  MAX_IMAGE_BYTES,
} from '../utils/imageValidator.js';

const MAX_CSV_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

const memoryStorage = multer.memoryStorage();

export const uploadCsvMiddleware = multer({
  storage: memoryStorage,
  limits: {
    fileSize: MAX_CSV_SIZE_BYTES,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    const filename = String(file.originalname || '').toLowerCase();
    const mime = String(file.mimetype || '').toLowerCase();
    const isCsv =
      filename.endsWith('.csv') ||
      mime === 'text/csv' ||
      mime === 'application/csv' ||
      mime === 'application/vnd.ms-excel' ||
      mime === 'text/plain';

    if (!isCsv) {
      return cb(
        new AppError('Only CSV files (.csv) are permitted for inventory import', 400, ERROR_CODES.BAD_REQUEST)
      );
    }
    return cb(null, true);
  },
});

export const uploadImageMiddleware = multer({
  storage: memoryStorage,
  limits: {
    fileSize: MAX_IMAGE_BYTES,
    files: 1,
  },
  fileFilter(_req, file, cb) {
    const ext = path.extname(String(file.originalname || '')).toLowerCase();
    const mime = String(file.mimetype || '').toLowerCase().trim();
    if (!ALLOWED_IMAGE_MIME_TYPES.has(mime) || (ext && !ALLOWED_IMAGE_EXTENSIONS.has(ext))) {
      return cb(
        new AppError(
          'Unsupported image file. Only JPEG, PNG, and WebP images up to 5 MB are allowed.',
          400,
          ERROR_CODES.BAD_REQUEST
        )
      );
    }
    return cb(null, true);
  },
});
