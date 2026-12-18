import mongoose from 'mongoose';
import { imageAssetSchema } from './schemas/imageAsset.schema.js';
import {
  normalizeCategory,
  normalizeManufacturer,
  normalizePartNumber,
} from '../utils/partNormalizer.js';

const sparePartSchema = new mongoose.Schema(
  {
    partName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 160,
    },
    partNumber: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    normalizedPartNumber: {
      type: String,
      required: true,
      trim: true,
    },
    manufacturer: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    normalizedManufacturer: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    machineModels: {
      type: [String],
      default: [],
      set: (list) => [...new Set((list || []).map((v) => String(v).trim()).filter(Boolean))],
    },
    technicalSpecs: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    alternativePartNumbers: {
      type: [String],
      default: [],
      set: (list) => [...new Set((list || []).map((v) => String(v).trim().toUpperCase()).filter(Boolean))],
    },
    unitOfMeasure: {
      type: String,
      trim: true,
      default: 'UNIT',
      maxlength: 30,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    images: {
      type: [imageAssetSchema],
      default: [],
    },
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      default: null,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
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

sparePartSchema.pre('validate', function syncNormalizedFields() {
  if (this.partNumber) {
    this.normalizedPartNumber = normalizePartNumber(this.partNumber);
  }
  if (this.manufacturer) {
    this.normalizedManufacturer = normalizeManufacturer(this.manufacturer);
  }
  if (this.category) {
    this.category = normalizeCategory(this.category);
  }
});

sparePartSchema.index(
  { normalizedPartNumber: 1, normalizedManufacturer: 1 },
  { unique: true }
);
sparePartSchema.index({ category: 1, normalizedManufacturer: 1 });
sparePartSchema.index({ machineModels: 1 });
sparePartSchema.index({ partName: 'text', partNumber: 'text', manufacturer: 'text' });

export const SparePart = mongoose.model('SparePart', sparePartSchema);
