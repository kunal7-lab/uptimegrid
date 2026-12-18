import { z } from 'zod';

export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, 'Invalid MongoDB ObjectId');

export const idParamSchema = z.object({
  id: objectIdSchema,
});

export const paginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const addressSchema = z.object({
  line1: z.string().trim().min(2).max(200),
  city: z.string().trim().min(2).max(80),
  state: z.string().trim().min(2).max(80),
  postalCode: z.string().trim().max(20).optional(),
  country: z.string().trim().min(2).max(80).default('India'),
  industrialZone: z.string().trim().max(100).optional(),
});

export const coordinatesSchema = z.object({
  longitude: z.coerce.number().min(-180).max(180),
  latitude: z.coerce.number().min(-90).max(90),
});

export const imageAssetInputSchema = z.object({
  url: z
    .string()
    .trim()
    .url()
    .refine((val) => /^https:\/\/res\.cloudinary\.com\//i.test(val), {
      message: 'Image URL must be hosted on Cloudinary HTTPS',
    }),
  publicId: z
    .string()
    .trim()
    .min(3)
    .max(300)
    .refine((val) => val.startsWith('uptimegrid/'), {
      message: 'Invalid Cloudinary asset publicId scope',
    }),
  category: z
    .enum(['SPARE_PART', 'DAMAGED_MACHINERY', 'EMERGENCY_SOS', 'SUPPLIER_PRODUCT'])
    .optional(),
  caption: z.string().trim().max(200).optional(),
  checksum: z.string().trim().max(128).optional(),
  width: z.coerce.number().int().positive().optional(),
  height: z.coerce.number().int().positive().optional(),
  format: z.string().trim().max(20).optional(),
  bytes: z.coerce.number().int().positive().optional(),
});
