import { z } from 'zod';
import { ORG_TYPES, ROLES } from '../constants/index.js';
import { addressSchema, coordinatesSchema } from './common.validator.js';

const inlineOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(140),
  type: z.enum(Object.values(ORG_TYPES)),
  industrySector: z.string().trim().max(100).optional(),
  registrationNumber: z.string().trim().max(80).optional(),
  contactEmail: z.string().trim().email().optional(),
  contactPhone: z.string().trim().min(6).max(30),
  address: addressSchema,
  coordinates: coordinatesSchema,
});

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().max(160),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128),
  role: z.enum(Object.values(ROLES)).default(ROLES.MAINTENANCE_ENGINEER),
  phone: z.string().trim().max(30).optional(),
  jobTitle: z.string().trim().max(100).optional(),
  organization: inlineOrganizationSchema.optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
});

export const refreshSchema = z.object({
  refreshToken: z.string().trim().min(10).optional(),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(30).optional(),
  jobTitle: z.string().trim().max(100).optional(),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z
    .string()
    .min(8, 'New password must be at least 8 characters')
    .max(128),
});

export const googleAuthSchema = z.object({
  credential: z.string().trim().min(20, 'Google ID token credential is required'),
  role: z.enum(Object.values(ROLES)).optional().default(ROLES.MAINTENANCE_ENGINEER),
});
