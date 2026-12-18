import crypto from 'node:crypto';
import path from 'node:path';
import { ERROR_CODES } from '../constants/index.js';
import { AppError } from './AppError.js';

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB (Free-Plan friendly)

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const ALLOWED_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);

export function detectImageFormatByMagicBytes(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 12) {
    return null;
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpeg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }

  // WebP: "RIFF" .... "WEBP"
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }

  return null;
}

const MIME_TO_EXPECTED_FORMAT = {
  'image/jpeg': 'jpeg',
  'image/png': 'png',
  'image/webp': 'webp',
};

const EXT_TO_EXPECTED_FORMAT = {
  '.jpg': 'jpeg',
  '.jpeg': 'jpeg',
  '.png': 'png',
  '.webp': 'webp',
};

export function validateImageUpload({ buffer, mimetype, originalname } = {}) {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new AppError('Image file is empty or missing', 400, ERROR_CODES.BAD_REQUEST);
  }

  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new AppError(
      'Image exceeds the 5 MB maximum allowed file size',
      400,
      ERROR_CODES.BAD_REQUEST
    );
  }

  const normalizedMime = String(mimetype || '').toLowerCase().trim();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(normalizedMime)) {
    throw new AppError(
      'Unsupported image MIME type. Only JPEG, PNG, and WebP images are permitted.',
      400,
      ERROR_CODES.BAD_REQUEST
    );
  }

  const ext = path.extname(String(originalname || '')).toLowerCase();
  if (ext && !ALLOWED_IMAGE_EXTENSIONS.has(ext)) {
    throw new AppError(
      'Unsupported file extension. Only .jpg, .jpeg, .png, and .webp are permitted.',
      400,
      ERROR_CODES.BAD_REQUEST
    );
  }

  const detectedFormat = detectImageFormatByMagicBytes(buffer);
  if (!detectedFormat) {
    throw new AppError(
      'File contents do not match a valid JPEG, PNG, or WebP image signature.',
      400,
      ERROR_CODES.BAD_REQUEST
    );
  }

  if (MIME_TO_EXPECTED_FORMAT[normalizedMime] !== detectedFormat) {
    throw new AppError(
      'File content signature does not match declared MIME type.',
      400,
      ERROR_CODES.BAD_REQUEST
    );
  }

  if (ext && EXT_TO_EXPECTED_FORMAT[ext] !== detectedFormat) {
    throw new AppError(
      'File extension does not match actual image contents.',
      400,
      ERROR_CODES.BAD_REQUEST
    );
  }

  const checksum = crypto.createHash('sha256').update(buffer).digest('hex');

  return {
    format: detectedFormat,
    bytes: buffer.length,
    checksum,
  };
}
