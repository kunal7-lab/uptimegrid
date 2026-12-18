import { z } from 'zod';
import { INVENTORY_SOURCE_TYPES, PART_CONDITIONS } from '../constants/index.js';
import {
  coordinatesSchema,
  imageAssetInputSchema,
  objectIdSchema,
  paginationQuerySchema,
} from './common.validator.js';

export const listPartsQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(120).optional(),
  partNumber: z.string().trim().max(80).optional(),
  manufacturer: z.string().trim().max(100).optional(),
  category: z.string().trim().max(80).optional(),
  machineModel: z.string().trim().max(100).optional(),
});

export const createPartSchema = z.object({
  partName: z.string().trim().min(2).max(160),
  partNumber: z.string().trim().min(1).max(80),
  manufacturer: z.string().trim().min(1).max(100),
  category: z.string().trim().min(1).max(80),
  machineModels: z.array(z.string().trim().min(1).max(100)).max(50).default([]),
  technicalSpecs: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
  alternativePartNumbers: z.array(z.string().trim().min(1).max(80)).max(30).default([]),
  unitOfMeasure: z.string().trim().min(1).max(30).default('UNIT'),
  description: z.string().trim().max(1000).optional(),
  images: z.array(imageAssetInputSchema).max(5).optional(),
});

export const updatePartSchema = createPartSchema.partial().extend({
  isActive: z.boolean().optional(),
});

export const listInventoryQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().max(120).optional(),
  partNumber: z.string().trim().max(80).optional(),
  manufacturer: z.string().trim().max(100).optional(),
  category: z.string().trim().max(80).optional(),
  machineModel: z.string().trim().max(100).optional(),
  condition: z.enum(Object.values(PART_CONDITIONS)).optional(),
  sourceType: z.enum(Object.values(INVENTORY_SOURCE_TYPES)).optional(),
  organizationId: objectIdSchema.optional(),
  availableOnly: z
    .union([z.boolean(), z.string()])
    .transform((v) => (typeof v === 'boolean' ? v : v === 'true'))
    .optional(),
  lowStockOnly: z
    .union([z.boolean(), z.string()])
    .transform((v) => (typeof v === 'boolean' ? v : v === 'true'))
    .optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  radiusKm: z.coerce.number().min(1).max(2000).default(150),
  sortBy: z.enum(['updatedAt', 'unitPrice', 'quantity', 'estimatedDispatchHours', 'lastStockConfirmedAt']).default('updatedAt'),
  sortOrder: z.enum(['asc', 'desc']).default('desc'),
});

export const createInventorySchema = z.object({
  sparePartId: objectIdSchema.optional(),
  partName: z.string().trim().min(2).max(160).optional(),
  partNumber: z.string().trim().min(1).max(80).optional(),
  manufacturer: z.string().trim().min(1).max(100).optional(),
  category: z.string().trim().min(1).max(80).optional(),
  machineModels: z.array(z.string().trim().min(1).max(100)).max(50).default([]),
  technicalSpecs: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
  quantity: z.coerce.number().int().min(0),
  lowStockThreshold: z.coerce.number().int().min(0).default(2),
  unitPrice: z.coerce.number().min(0),
  currency: z.string().trim().max(10).default('INR'),
  warehouseName: z.string().trim().max(120).optional(),
  coordinates: coordinatesSchema.optional(),
  address: z
    .object({
      city: z.string().trim().max(80).optional(),
      state: z.string().trim().max(80).optional(),
      industrialZone: z.string().trim().max(100).optional(),
    })
    .optional(),
  condition: z.enum(Object.values(PART_CONDITIONS)).default(PART_CONDITIONS.NEW),
  isAvailable: z.boolean().default(true),
  estimatedDispatchHours: z.coerce.number().min(0.25).max(720).default(3),
  images: z.array(imageAssetInputSchema).max(5).optional(),
  isSharedResource: z.boolean().default(false),
  sharingConditions: z
    .object({
      terms: z.string().trim().max(500).optional(),
      returnRequired: z.boolean().optional(),
      maxBorrowDays: z.coerce.number().int().min(1).max(365).optional(),
      approvalRequired: z.boolean().optional(),
      notes: z.string().trim().max(500).optional(),
    })
    .optional(),
});

export const updateInventorySchema = z.object({
  quantity: z.coerce.number().int().min(0).optional(),
  quantityDelta: z.coerce.number().int().optional(),
  lowStockThreshold: z.coerce.number().int().min(0).optional(),
  unitPrice: z.coerce.number().min(0).optional(),
  warehouseName: z.string().trim().max(120).optional(),
  coordinates: coordinatesSchema.optional(),
  condition: z.enum(Object.values(PART_CONDITIONS)).optional(),
  isAvailable: z.boolean().optional(),
  estimatedDispatchHours: z.coerce.number().min(0.25).max(720).optional(),
  machineModels: z.array(z.string().trim().min(1).max(100)).max(50).optional(),
  technicalSpecs: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
  images: z.array(imageAssetInputSchema).max(5).optional(),
  isSharedResource: z.boolean().optional(),
  sharingConditions: z
    .object({
      terms: z.string().trim().max(500).optional(),
      returnRequired: z.boolean().optional(),
      maxBorrowDays: z.coerce.number().int().min(1).max(365).optional(),
      approvalRequired: z.boolean().optional(),
      notes: z.string().trim().max(500).optional(),
    })
    .optional(),
});

export const confirmStockSchema = z.object({
  confirmedQuantity: z.coerce.number().int().min(0).optional(),
  isAvailable: z.boolean().optional(),
  estimatedDispatchHours: z.coerce.number().min(0.25).max(720).optional(),
});
