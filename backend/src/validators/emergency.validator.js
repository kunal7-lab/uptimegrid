import { z } from 'zod';
import { EMERGENCY_STATUS, URGENCY_LEVELS } from '../constants/index.js';
import {
  coordinatesSchema,
  imageAssetInputSchema,
  objectIdSchema,
  paginationQuerySchema,
} from './common.validator.js';

export const createEmergencyRequestSchema = z.object({
  title: z.string().trim().min(3).max(200).optional(),
  description: z.string().trim().max(2000).optional(),
  machineModel: z.string().trim().max(120).optional(),
  partName: z.string().trim().min(2).max(160),
  partNumber: z.string().trim().max(80).optional(),
  manufacturer: z.string().trim().max(100).optional(),
  category: z.string().trim().max(80).optional(),
  technicalSpecs: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).default({}),
  requiredQuantity: z.coerce.number().int().min(1).max(10000),
  urgency: z.enum(Object.values(URGENCY_LEVELS)).default(URGENCY_LEVELS.HIGH),
  maxDeliveryHours: z.coerce.number().min(0.25).max(720).default(6),
  deliveryDeadline: z.string().datetime().optional(),
  coordinates: coordinatesSchema.optional(),
  address: z
    .object({
      line1: z.string().trim().max(200).optional(),
      city: z.string().trim().max(80).optional(),
      state: z.string().trim().max(80).optional(),
      industrialZone: z.string().trim().max(100).optional(),
    })
    .optional(),
  searchRadiusKm: z.coerce.number().min(1).max(2000).default(150),
  downtimeCostPerHour: z.coerce.number().min(0).default(0),
  baselineProcurementHours: z.coerce.number().min(0).default(24),
  proposedProcurementHours: z.coerce.number().min(0).optional(),
  elapsedDowntimeHours: z.coerce.number().min(0).default(0),
  estimatedRepairHours: z.coerce.number().min(0).default(2),
  images: z.array(imageAssetInputSchema).max(5).optional(),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

export const listEmergencyRequestsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(Object.values(EMERGENCY_STATUS)).optional(),
  urgency: z.enum(Object.values(URGENCY_LEVELS)).optional(),
  scope: z.enum(['all', 'mine']).default('all'),
});

export const supplierResponseSchema = z.object({
  inventoryId: objectIdSchema.optional(),
  quotedUnitPrice: z.coerce.number().min(0),
  currency: z.string().trim().max(10).default('INR'),
  availableQuantity: z.coerce.number().int().min(1),
  confirmedInStock: z.boolean().default(true),
  estimatedDispatchHours: z.coerce.number().min(0.25).max(720),
  notes: z.string().trim().max(1000).optional(),
});

export const acceptQuotationSchema = z.object({
  responseId: objectIdSchema,
  expiresInHours: z.coerce.number().min(0.5).max(720).optional(),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

export const cancelEmergencyRequestSchema = z.object({
  reason: z.string().trim().min(2).max(300).default('Cancelled by requester'),
});

export const updateEmergencyStatusSchema = z.object({
  status: z.enum(Object.values(EMERGENCY_STATUS)),
  reason: z.string().trim().max(300).optional(),
  dispatchDetails: z
    .object({
      carrier: z.string().trim().max(120).optional(),
      trackingReference: z.string().trim().max(120).optional(),
      estimatedArrivalAt: z.string().datetime().optional(),
      notes: z.string().trim().max(500).optional(),
    })
    .optional(),
});
