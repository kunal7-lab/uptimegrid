import { z } from 'zod';
import { paginationQuerySchema } from './common.validator.js';

export const listNotificationsQuerySchema = paginationQuerySchema.extend({
  unreadOnly: z
    .union([z.boolean(), z.string()])
    .transform((v) => (typeof v === 'boolean' ? v : v === 'true'))
    .optional(),
});

export const analyticsDateRangeQuerySchema = z.object({
  from: z.string().datetime().optional(),
  to: z.string().datetime().optional(),
});

export const calculateDowntimeSchema = z.object({
  hourlyDowntimeCost: z.coerce.number().min(0),
  baselineProcurementHours: z.coerce.number().min(0),
  proposedProcurementHours: z.coerce.number().min(0),
  elapsedDowntimeHours: z.coerce.number().min(0).default(0),
  estimatedRepairHours: z.coerce.number().min(0).default(0),
  currency: z.string().trim().max(10).default('INR'),
});

export const registerFcmTokenSchema = z.object({
  token: z.string().trim().min(20).max(512),
  platform: z.enum(['web', 'android', 'ios']).default('web'),
});

export const unregisterFcmTokenSchema = z.object({
  token: z.string().trim().min(20).max(512),
});
