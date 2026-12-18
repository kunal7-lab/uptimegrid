import multer from 'multer';
import { ERROR_CODES } from '../constants/index.js';
import { AppError } from '../utils/AppError.js';

const MAX_CSV_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

const csvStorage = multer.memoryStorage();

export const uploadCsvMiddleware = multer({
  storage: csvStorage,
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
