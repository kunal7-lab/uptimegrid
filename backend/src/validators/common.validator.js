import { z } from 'zod';

export const ENTITY_ID_REGEX =
  /^(?:[a-fA-F0-9]{24}|[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}|c[a-z0-9]{20,})$/;

export function isValidEntityId(value) {
  return ENTITY_ID_REGEX.test(String(value || '').trim());
}

export const objectIdSchema = z
  .string()
  .trim()
  .regex(ENTITY_ID_REGEX, 'Invalid resource identifier');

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

const optionalPositiveInt = z.preprocess(
  (val) => (val === null || val === undefined || val === '' ? undefined : val),
  z.coerce.number().int().positive().optional()
);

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
    .nullish()
    .transform((val) => val ?? undefined),
  caption: z
    .string()
    .trim()
    .max(200)
    .nullish()
    .transform((val) => val || undefined),
  checksum: z
    .string()
    .trim()
    .max(128)
    .nullish()
    .transform((val) => val || undefined),
  width: optionalPositiveInt,
  height: optionalPositiveInt,
  format: z
    .string()
    .trim()
    .max(20)
    .nullish()
    .transform((val) => val || undefined),
  bytes: optionalPositiveInt,
});
