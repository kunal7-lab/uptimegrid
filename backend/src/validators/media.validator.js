import { z } from 'zod';
import { IMAGE_CATEGORIES } from '../models/schemas/imageAsset.schema.js';
import { objectIdSchema } from './common.validator.js';

export const uploadMediaBodySchema = z.object({
  category: z.enum(IMAGE_CATEGORIES).default('SPARE_PART'),
  caption: z.string().trim().max(200).optional(),
  targetType: z.enum(['part', 'inventory', 'emergency', 'supplier']).optional(),
  targetId: objectIdSchema.optional(),
  replacePublicId: z.string().trim().min(3).max(300).optional(),
});

export const deleteMediaBodySchema = z.object({
  publicId: z.string().trim().min(3).max(300),
  targetType: z.enum(['part', 'inventory', 'emergency', 'supplier']).optional(),
  targetId: objectIdSchema.optional(),
});
