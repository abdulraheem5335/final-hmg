const mongoose = require('mongoose');

// day: 0=Sunday .. 6=Saturday, matching JS Date#getDay()
const openingHourSchema = new mongoose.Schema(
  {
    day: { type: Number, required: true, min: 0, max: 6 },
    isClosed: { type: Boolean, default: false },
    open: { type: String, default: '10:00', match: /^([01]\d|2[0-3]):([0-5]\d)$/ },
    close: { type: String, default: '22:00', match: /^([01]\d|2[0-3]):([0-5]\d)$/ },
  },
  { _id: false }
);

const branchSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    address: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true, default: 'Sargodha' },
    phone: { type: String, trim: true },
    whatsapp: { type: String, trim: true },
    openingHours: {
      type: [openingHourSchema],
      validate: {
        validator: (arr) => arr.length === 7 && new Set(arr.map((d) => d.day)).size === 7,
        message: 'openingHours must have exactly one entry for each day of the week (0-6).',
      },
    },
    latitude: { type: Number },
    longitude: { type: Number },
    googleMapsUrl: { type: String, trim: true },
    image: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

branchSchema.index({ isActive: 1 });

module.exports = mongoose.model('Branch', branchSchema);
