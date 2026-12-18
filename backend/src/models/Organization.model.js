import mongoose from 'mongoose';
import { ORG_TYPES, VERIFICATION_STATUS } from '../constants/index.js';
import { geoPointSchema } from './schemas/geoPoint.schema.js';

const organizationSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 140,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    type: {
      type: String,
      enum: Object.values(ORG_TYPES),
      required: true,
    },
    industrySector: {
      type: String,
      trim: true,
      maxlength: 100,
      default: 'General Manufacturing',
    },
    registrationNumber: {
      type: String,
      trim: true,
      maxlength: 80,
    },
    contactEmail: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    contactPhone: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
    },
    address: {
      line1: { type: String, required: true, trim: true, maxlength: 200 },
      city: { type: String, required: true, trim: true, maxlength: 80 },
      state: { type: String, required: true, trim: true, maxlength: 80 },
      postalCode: { type: String, trim: true, maxlength: 20 },
      country: { type: String, trim: true, default: 'India', maxlength: 80 },
      industrialZone: { type: String, trim: true, maxlength: 100 },
    },
    location: {
      type: geoPointSchema,
      required: true,
    },
    verificationStatus: {
      type: String,
      enum: Object.values(VERIFICATION_STATUS),
      default: VERIFICATION_STATUS.UNVERIFIED,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

organizationSchema.index({ location: '2dsphere' });
organizationSchema.index({ type: 1, verificationStatus: 1, isActive: 1 });
organizationSchema.index({ 'address.city': 1, 'address.industrialZone': 1 });

export const Organization = mongoose.model('Organization', organizationSchema);
