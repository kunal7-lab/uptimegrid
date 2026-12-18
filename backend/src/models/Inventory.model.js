import mongoose from 'mongoose';
import { INVENTORY_SOURCE_TYPES, PART_CONDITIONS } from '../constants/index.js';
import { geoPointSchema } from './schemas/geoPoint.schema.js';
import { imageAssetSchema } from './schemas/imageAsset.schema.js';
import {
  normalizeCategory,
  normalizeManufacturer,
  normalizePartNumber,
} from '../utils/partNormalizer.js';

const inventorySchema = new mongoose.Schema(
  {
    organizationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SupplierProfile',
      default: null,
      index: true,
    },
    sparePartId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SparePart',
      required: true,
      index: true,
    },
    sourceType: {
      type: String,
      enum: Object.values(INVENTORY_SOURCE_TYPES),
      default: INVENTORY_SOURCE_TYPES.SUPPLIER_STOCK,
    },
    partName: {
      type: String,
      required: true,
      trim: true,
    },
    partNumber: {
      type: String,
      required: true,
      trim: true,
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
    },
    machineModels: {
      type: [String],
      default: [],
    },
    technicalSpecs: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    quantity: {
      type: Number,
      required: true,
      min: [0, 'Quantity cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'Quantity must be an integer',
      },
    },
    reservedQuantity: {
      type: Number,
      default: 0,
      min: [0, 'Reserved quantity cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'Reserved quantity must be an integer',
      },
    },
    lowStockThreshold: {
      type: Number,
      default: 2,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Low stock threshold must be an integer',
      },
    },
    unitPrice: {
      type: Number,
      required: true,
      min: [0, 'Unit price cannot be negative'],
    },
    currency: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'INR',
      maxlength: 10,
    },
    warehouseName: {
      type: String,
      trim: true,
      maxlength: 120,
      default: 'Primary Warehouse',
    },
    warehouseLocation: {
      type: geoPointSchema,
      required: true,
    },
    address: {
      city: { type: String, trim: true, maxlength: 80 },
      state: { type: String, trim: true, maxlength: 80 },
      industrialZone: { type: String, trim: true, maxlength: 100 },
    },
    condition: {
      type: String,
      enum: Object.values(PART_CONDITIONS),
      default: PART_CONDITIONS.NEW,
    },
    isAvailable: {
      type: Boolean,
      default: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastStockConfirmedAt: {
      type: Date,
      default: () => new Date(),
    },
    stockConfirmationCount: {
      type: Number,
      default: 1,
      min: 0,
    },
    estimatedDispatchHours: {
      type: Number,
      required: true,
      min: 0.25,
      max: 720,
      default: 3,
    },
    isSharedResource: {
      type: Boolean,
      default: false,
    },
    sharingConditions: {
      terms: { type: String, trim: true, maxlength: 500 },
      returnRequired: { type: Boolean, default: false },
      maxBorrowDays: { type: Number, min: 1, max: 365 },
      approvalRequired: { type: Boolean, default: true },
      notes: { type: String, trim: true, maxlength: 500 },
    },
    images: {
      type: [imageAssetSchema],
      default: [],
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

inventorySchema.virtual('availableQuantity').get(function getAvailableQuantity() {
  return Math.max(0, (this.quantity || 0) - (this.reservedQuantity || 0));
});

inventorySchema.virtual('isLowStock').get(function getIsLowStock() {
  const available = Math.max(0, (this.quantity || 0) - (this.reservedQuantity || 0));
  return available <= (this.lowStockThreshold ?? 2);
});

inventorySchema.pre('validate', function validateInventoryInvariants() {
  if (this.partNumber) {
    this.normalizedPartNumber = normalizePartNumber(this.partNumber);
  }
  if (this.manufacturer) {
    this.normalizedManufacturer = normalizeManufacturer(this.manufacturer);
  }
  if (this.category) {
    this.category = normalizeCategory(this.category);
  }
  if ((this.reservedQuantity || 0) > (this.quantity || 0)) {
    throw new Error('Reserved quantity cannot exceed total stock quantity');
  }
});

inventorySchema.index({ warehouseLocation: '2dsphere' });
inventorySchema.index(
  { organizationId: 1, sparePartId: 1, condition: 1, isSharedResource: 1 },
  { unique: true }
);
inventorySchema.index({ normalizedPartNumber: 1, isActive: 1, isAvailable: 1 });
inventorySchema.index({ normalizedManufacturer: 1, category: 1, isActive: 1 });
inventorySchema.index({ isSharedResource: 1, isActive: 1, isAvailable: 1 });

export const Inventory = mongoose.model('Inventory', inventorySchema);
