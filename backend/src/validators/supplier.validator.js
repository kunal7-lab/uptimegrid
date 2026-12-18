import { z } from 'zod';
import { VERIFICATION_STATUS } from '../constants/index.js';
import {
  addressSchema,
  coordinatesSchema,
  imageAssetInputSchema,
  paginationQuerySchema,
} from './common.validator.js';

export const listSuppliersQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(120).optional(),
  manufacturer: z.string().trim().max(80).optional(),
  category: z.string().trim().max(80).optional(),
  verificationStatus: z.enum(Object.values(VERIFICATION_STATUS)).optional(),
  city: z.string().trim().max(80).optional(),
  industrialZone: z.string().trim().max(100).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  radiusKm: z.coerce.number().min(1).max(2000).default(100),
});

export const createSupplierSchema = z.object({
  displayName: z.string().trim().min(2).max(140),
  description: z.string().trim().max(1000).optional(),
  contactName: z.string().trim().min(2).max(100),
  contactEmail: z.string().trim().email(),
  contactPhone: z.string().trim().min(6).max(30),
  emergencyPhone: z.string().trim().max(30).optional(),
  address: addressSchema,
  coordinates: coordinatesSchema,
  operatingHours: z
    .object({
      weekdays: z.string().trim().max(40).optional(),
      saturday: z.string().trim().max(40).optional(),
      sunday: z.string().trim().max(40).optional(),
      timezone: z.string().trim().max(60).optional(),
      is24x7Emergency: z.boolean().optional(),
    })
    .optional(),
  supportedManufacturers: z.array(z.string().trim().min(1).max(80)).max(100).default([]),
  availableCategories: z.array(z.string().trim().min(1).max(80)).max(100).default([]),
  serviceAreas: z.array(z.string().trim().min(1).max(100)).max(100).default([]),
  maxDispatchRadiusKm: z.coerce.number().min(1).max(5000).default(150),
  averageDispatchHours: z.coerce.number().min(0.25).max(720).default(3),
  images: z.array(imageAssetInputSchema).max(5).optional(),
  verificationStatus: z.enum(Object.values(VERIFICATION_STATUS)).optional(),
});

export const updateSupplierSchema = createSupplierSchema.partial().extend({
  isActive: z.boolean().optional(),
});
