import { z } from 'zod';
import { URGENCY_LEVELS } from '../constants/index.js';
import { coordinatesSchema } from './common.validator.js';

export const extractRequirementSchema = z.object({
  text: z.string().trim().min(3, 'Requirement text must be at least 3 characters').max(2000),
});

export const searchPartsSchema = z
  .object({
    text: z.string().trim().max(2000).optional(),
    partName: z.string().trim().max(160).optional(),
    partNumber: z.string().trim().max(80).optional(),
    manufacturer: z.string().trim().max(100).optional(),
    category: z.string().trim().max(80).optional(),
    machineModel: z.string().trim().max(100).optional(),
    technicalSpecs: z.record(z.string(), z.union([z.string(), z.number(), z.boolean()])).optional(),
    quantity: z.coerce.number().int().min(1).max(10000).optional(),
    urgency: z.enum(Object.values(URGENCY_LEVELS)).optional(),
    maxDeliveryHours: z.coerce.number().positive().max(720).optional(),
    strictDeadline: z.boolean().default(false),
    includeOutOfStock: z.boolean().default(false),
    coordinates: coordinatesSchema.optional(),
    radiusKm: z.coerce.number().min(1).max(2000).default(150),
    weights: z
      .object({
        technicalMatch: z.number().min(0).max(1),
        stockAvailability: z.number().min(0).max(1),
        deliveryPriority: z.number().min(0).max(1),
        proximity: z.number().min(0).max(1),
        supplierVerification: z.number().min(0).max(1),
      })
      .optional(),
  })
  .refine(
    (data) =>
      Boolean(
        data.text ||
          data.partNumber ||
          data.partName ||
          data.manufacturer ||
          data.category ||
          data.machineModel
      ),
    {
      message: 'Provide natural language text or at least one search parameter',
    }
  );
