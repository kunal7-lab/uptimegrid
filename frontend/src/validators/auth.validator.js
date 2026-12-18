import { z } from 'zod';
import { ORG_TYPES, PUBLIC_ROLES } from '../constants';

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
  email: z.string().trim().email('Enter a valid email address').max(160),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .max(128),
  role: z.enum(PUBLIC_ROLES),
  phone: z.string().trim().max(30).optional(),
  jobTitle: z.string().trim().max(100).optional(),
});

export const organizationSchema = z.object({
  name: z.string().trim().min(2, 'Organization name is required').max(140),
  type: z.enum(Object.values(ORG_TYPES)),
  industrySector: z.string().trim().max(100).optional(),
  registrationNumber: z.string().trim().max(80).optional(),
  contactEmail: z.string().trim().email('Valid contact email is required'),
  contactPhone: z.string().trim().min(6, 'Contact phone is required').max(30),
  line1: z.string().trim().min(2, 'Street / plot address is required').max(200),
  city: z.string().trim().min(2, 'City is required').max(80),
  state: z.string().trim().min(2, 'State is required').max(80),
  postalCode: z.string().trim().max(20).optional(),
  industrialZone: z.string().trim().max(100).optional(),
  longitude: z.coerce.number().min(-180).max(180),
  latitude: z.coerce.number().min(-90).max(90),
});

export const profileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(100),
  phone: z.string().trim().max(30).optional(),
  jobTitle: z.string().trim().max(100).optional(),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: z
      .string()
      .min(8, 'New password must be at least 8 characters')
      .max(128),
    confirmPassword: z.string().min(1, 'Please confirm new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match',
  });
