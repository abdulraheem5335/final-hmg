const mongoose = require('mongoose');

const SERVICE_CATEGORIES = ['Hair', 'Beard', 'Shave', 'Skin', 'Packages'];

const serviceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    description: { type: String, trim: true, default: '' },
    category: { type: String, enum: SERVICE_CATEGORIES, required: true },
    price: { type: Number, required: true, min: 0 },
    duration: { type: Number, required: true, min: 5, comment: 'minutes' },
    image: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
    sortOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

serviceSchema.index({ category: 1, isActive: 1, sortOrder: 1 });

module.exports = mongoose.model('Service', serviceSchema);
module.exports.SERVICE_CATEGORIES = SERVICE_CATEGORIES;
