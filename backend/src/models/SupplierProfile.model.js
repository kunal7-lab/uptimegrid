import mongoose from 'mongoose';
import { VERIFICATION_STATUS } from '../constants/index.js';
import { geoPointSchema } from './schemas/geoPoint.schema.js';
import { imageAssetSchema } from './schemas/imageAsset.schema.js';

const supplierProfileSchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      unique: true,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 140,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    contactName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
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
    emergencyPhone: {
      type: String,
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
    verifiedAt: {
      type: Date,
      default: null,
    },
    verifiedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    operatingHours: {
      weekdays: { type: String, trim: true, default: '08:00-20:00' },
      saturday: { type: String, trim: true, default: '09:00-18:00' },
      sunday: { type: String, trim: true, default: 'Emergency only' },
      timezone: { type: String, trim: true, default: 'Asia/Kolkata' },
      is24x7Emergency: { type: Boolean, default: false },
    },
    supportedManufacturers: {
      type: [String],
      default: [],
      set: (list) => [...new Set((list || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean))],
    },
    availableCategories: {
      type: [String],
      default: [],
      set: (list) => [...new Set((list || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean))],
    },
    serviceAreas: {
      type: [String],
      default: [],
      set: (list) => [...new Set((list || []).map((v) => String(v).trim()).filter(Boolean))],
    },
    maxDispatchRadiusKm: {
      type: Number,
      min: 1,
      max: 5000,
      default: 150,
    },
    averageDispatchHours: {
      type: Number,
      min: 0.25,
      max: 720,
      default: 3,
    },
    reliabilityScore: {
      type: Number,
      min: 0,
      max: 100,
      default: 75,
    },
    images: {
      type: [imageAssetSchema],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

supplierProfileSchema.index({ location: '2dsphere' });
supplierProfileSchema.index({ verificationStatus: 1, isActive: 1 });
supplierProfileSchema.index({ supportedManufacturers: 1 });
supplierProfileSchema.index({ availableCategories: 1 });
supplierProfileSchema.index({ 'address.city': 1, 'address.industrialZone': 1 });

export const SupplierProfile = mongoose.model('SupplierProfile', supplierProfileSchema);
