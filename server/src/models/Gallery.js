const mongoose = require('mongoose');

const GALLERY_CATEGORIES = ['Hair', 'Fade', 'Beard', 'Shave', 'Interior'];

const gallerySchema = new mongoose.Schema(
  {
    imageUrl: { type: String, required: true, trim: true },
    altText: { type: String, required: true, trim: true },
    category: { type: String, enum: GALLERY_CATEGORIES, required: true },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

gallerySchema.index({ category: 1, isActive: 1, order: 1 });

module.exports = mongoose.model('Gallery', gallerySchema);
module.exports.GALLERY_CATEGORIES = GALLERY_CATEGORIES;
