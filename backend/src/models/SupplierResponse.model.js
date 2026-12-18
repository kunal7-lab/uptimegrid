import mongoose from 'mongoose';

const supplierResponseSchema = new mongoose.Schema(
  {
    emergencyRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EmergencyRequest',
      required: true,
      index: true,
    },
    supplierOrgId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Organization',
      required: true,
      index: true,
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'SupplierProfile',
      default: null,
    },
    inventoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Inventory',
      default: null,
    },
    respondedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    quotedUnitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    currency: {
      type: String,
      trim: true,
      uppercase: true,
      default: 'INR',
    },
    availableQuantity: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'availableQuantity must be an integer',
      },
    },
    confirmedInStock: {
      type: Boolean,
      default: true,
    },
    estimatedDispatchHours: {
      type: Number,
      required: true,
      min: 0.25,
      max: 720,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    status: {
      type: String,
      enum: ['SUBMITTED', 'ACCEPTED', 'REJECTED', 'WITHDRAWN'],
      default: 'SUBMITTED',
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

supplierResponseSchema.index(
  { emergencyRequestId: 1, supplierOrgId: 1 },
  { unique: true }
);

export const SupplierResponse = mongoose.model('SupplierResponse', supplierResponseSchema);
