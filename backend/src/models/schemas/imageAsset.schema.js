import mongoose from 'mongoose';

export const IMAGE_CATEGORIES = Object.freeze([
  'SPARE_PART',
  'DAMAGED_MACHINERY',
  'EMERGENCY_SOS',
  'SUPPLIER_PRODUCT',
]);

export const imageAssetSchema = new mongoose.Schema(
  {
    url: { type: String, required: true, trim: true, maxlength: 600 },
    publicId: { type: String, required: true, trim: true, maxlength: 300 },
    category: {
      type: String,
      enum: IMAGE_CATEGORIES,
      default: 'SPARE_PART',
    },
    caption: { type: String, trim: true, maxlength: 200 },
    checksum: { type: String, trim: true, maxlength: 128 },
    width: { type: Number },
    height: { type: Number },
    format: { type: String, trim: true, maxlength: 20 },
    bytes: { type: Number },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    uploadedAt: { type: Date, default: () => new Date() },
  },
  { _id: false }
);
