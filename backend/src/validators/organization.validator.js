import { z } from 'zod';
import { ORG_TYPES, VERIFICATION_STATUS } from '../constants/index.js';
import { addressSchema, coordinatesSchema } from './common.validator.js';

export const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(140),
  type: z.enum(Object.values(ORG_TYPES)),
  industrySector: z.string().trim().max(100).optional(),
  registrationNumber: z.string().trim().max(80).optional(),
  contactEmail: z.string().trim().email(),
  contactPhone: z.string().trim().min(6).max(30),
  address: addressSchema,
  coordinates: coordinatesSchema,
});

export const updateOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(140).optional(),
  type: z.enum(Object.values(ORG_TYPES)).optional(),
  industrySector: z.string().trim().max(100).optional(),
  registrationNumber: z.string().trim().max(80).optional(),
  contactEmail: z.string().trim().email().optional(),
  contactPhone: z.string().trim().min(6).max(30).optional(),
  address: addressSchema.partial().optional(),
  coordinates: coordinatesSchema.optional(),
  verificationStatus: z.enum(Object.values(VERIFICATION_STATUS)).optional(),
});
