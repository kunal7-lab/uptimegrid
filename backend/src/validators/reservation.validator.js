import { z } from 'zod';
import { RESERVATION_STATUS } from '../constants/index.js';
import { objectIdSchema, paginationQuerySchema } from './common.validator.js';

export const listReservationsQuerySchema = paginationQuerySchema.extend({
  status: z.enum(Object.values(RESERVATION_STATUS)).optional(),
});

export const createReservationSchema = z.object({
  inventoryId: objectIdSchema,
  quantity: z.coerce.number().int().min(1).max(10000),
  emergencyRequestId: objectIdSchema.optional(),
  expiresInHours: z.coerce.number().min(0.5).max(720).default(6),
  notes: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().trim().min(1).max(120).optional(),
});

export const cancelReservationSchema = z.object({
  reason: z.string().trim().max(300).default('Cancelled by user'),
});
