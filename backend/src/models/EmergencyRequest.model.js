import mongoose from 'mongoose';
import { EMERGENCY_STATUS, URGENCY_LEVELS } from '../constants/index.js';
import { geoPointSchema } from './schemas/geoPoint.schema.js';
import { imageAssetSchema } from './schemas/imageAsset.schema.js';

const statusHistoryEntrySchema = new mongoose.Schema(
  {
    from: { type: String, default: null },
    to: { type: String, required: true },
    changedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reason: { type: String, trim: true, maxlength: 300 },
    timestamp: { type: Date, default: () => new Date() },
  },
  { _id: false }
);

const emergencyRequestSchema = new mongoose.Schema(
  {
    requestCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    requesterOrgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 2000,
    },
    machineModel: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    partName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    partNumber: {
      type: String,
      trim: true,
      maxlength: 80,
    },
    normalizedPartNumber: {
      type: String,
      trim: true,
      index: true,
    },
    manufacturer: {
      type: String,
      trim: true,
      maxlength: 100,
    },
    category: {
      type: String,
      trim: true,
      maxlength: 80,
    },
    technicalSpecs: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    requiredQuantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'requiredQuantity must be an integer',
      },
    },
    urgency: {
      type: String,
      enum: Object.values(URGENCY_LEVELS),
      default: URGENCY_LEVELS.HIGH,
    },
    deliveryDeadline: {
      type: Date,
      required: true,
    },
    maxDeliveryHours: {
      type: Number,
      min: 0.25,
      max: 720,
      default: 6,
    },
    factoryLocation: {
      type: geoPointSchema,
      required: true,
    },
    address: {
      line1: { type: String, trim: true, maxlength: 200 },
      city: { type: String, trim: true, maxlength: 80 },
      state: { type: String, trim: true, maxlength: 80 },
      industrialZone: { type: String, trim: true, maxlength: 100 },
    },
    downtimeCostPerHour: {
      type: Number,
      min: 0,
      default: 0,
    },
    baselineProcurementHours: {
      type: Number,
      min: 0,
      default: 24,
    },
    proposedProcurementHours: {
      type: Number,
      min: 0,
      default: 4,
    },
    elapsedDowntimeHours: {
      type: Number,
      min: 0,
      default: 0,
    },
    estimatedRepairHours: {
      type: Number,
      min: 0,
      default: 2,
    },
    status: {
      type: String,
      enum: Object.values(EMERGENCY_STATUS),
      default: EMERGENCY_STATUS.OPEN,
      index: true,
    },
    acceptedResponseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SupplierResponse',
      default: null,
    },
    acceptedSupplierOrgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      default: null,
    },
    activeReservationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Reservation',
      default: null,
    },
    notifiedSupplierOrgIds: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'Organization',
      default: [],
    },
    dispatchDetails: {
      carrier: { type: String, trim: true, maxlength: 120 },
      trackingReference: { type: String, trim: true, maxlength: 120 },
      dispatchedAt: { type: Date },
      estimatedArrivalAt: { type: Date },
      deliveredAt: { type: Date },
      notes: { type: String, trim: true, maxlength: 500 },
    },
    statusHistory: {
      type: [statusHistoryEntrySchema],
      default: [],
    },
    images: {
      type: [imageAssetSchema],
      default: [],
    },
    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    expiresAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

emergencyRequestSchema.index({ factoryLocation: '2dsphere' });
emergencyRequestSchema.index({ requesterOrgId: 1, status: 1, createdAt: -1 });
emergencyRequestSchema.index({ acceptedSupplierOrgId: 1, status: 1 });
emergencyRequestSchema.index(
  { requesterOrgId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);

export const EmergencyRequest = mongoose.model('EmergencyRequest', emergencyRequestSchema);
