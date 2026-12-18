import { z } from 'zod';
import { createInventorySchema, listInventoryQuerySchema } from './inventory.validator.js';

export const listSharedResourcesQuerySchema = listInventoryQuerySchema;

export const createSharedResourceSchema = createInventorySchema.extend({
  isSharedResource: z.boolean().default(true),
  sharingConditions: z
    .object({
      terms: z.string().trim().max(500).default('Inter-factory emergency spare sharing'),
      returnRequired: z.boolean().default(false),
      maxBorrowDays: z.coerce.number().int().min(1).max(365).optional(),
      approvalRequired: z.boolean().default(true),
      notes: z.string().trim().max(500).optional(),
    })
    .default({}),
});

export const requestSharedResourceSchema = z.object({
  quantity: z.coerce.number().int().min(1).max(10000),
  purpose: z.string().trim().min(3).max(500),
  expectedReturnDate: z.string().datetime().optional(),
  expiresInHours: z.coerce.number().min(1).max(720).default(24),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

export const decideSharedResourceSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT']),
  decisionNotes: z.string().trim().max(500).optional(),
  expiresInHours: z.coerce.number().min(1).max(720).optional(),
});
