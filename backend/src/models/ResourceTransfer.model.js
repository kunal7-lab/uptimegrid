import mongoose from 'mongoose';
import { RESOURCE_TRANSFER_STATUS } from '../constants/index.js';

const resourceTransferSchema = new mongoose.Schema(
  {
    transferCode: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    inventoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Inventory',
      required: true,
      index: true,
    },
    ownerOrgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    requesterOrgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    approvedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    reservationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Reservation',
      default: null,
    },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: 'Transfer quantity must be a positive integer',
      },
    },
    purpose: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    expectedReturnDate: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: Object.values(RESOURCE_TRANSFER_STATUS),
      default: RESOURCE_TRANSFER_STATUS.PENDING,
      index: true,
    },
    decisionNotes: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: 120,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

resourceTransferSchema.index(
  { requesterOrgId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);

export const ResourceTransfer = mongoose.model('ResourceTransfer', resourceTransferSchema);
