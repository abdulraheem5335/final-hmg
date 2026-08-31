const mongoose = require('mongoose');

const BOOKING_STATUSES = ['pending', 'confirmed', 'completed', 'cancelled', 'no_show'];
const BOOKING_SOURCES = ['website', 'whatsapp', 'phone', 'admin'];

// Snapshot of a service at booking time, so later price/duration edits
// never silently rewrite historical bookings or revenue reports.
const bookedServiceSchema = new mongoose.Schema(
  {
    service: { type: mongoose.Schema.Types.ObjectId, ref: 'Service' },
    name: { type: String, required: true },
    price: { type: Number, required: true, min: 0 },
    duration: { type: Number, required: true, min: 5 },
  },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
  {
    bookingNumber: { type: String, required: true, unique: true, index: true },

    customer: {
      name: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true, index: true },
      email: { type: String, trim: true, default: '' },
    },
    customerRef: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer' },

    branch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', required: true, index: true },
    services: {
      type: [bookedServiceSchema],
      validate: { validator: (arr) => arr.length > 0, message: 'A booking needs at least one service.' },
    },

    // Stored as plain "YYYY-MM-DD" / "HH:MM" strings (branch-local, Asia/Karachi)
    // rather than a single UTC Date, so slot math never depends on server timezone.
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/, index: true },
    startTime: { type: String, required: true, match: /^([01]\d|2[0-3]):([0-5]\d)$/ },
    endTime: { type: String, required: true, match: /^([01]\d|2[0-3]):([0-5]\d)$/ },

    totalPrice: { type: Number, required: true, min: 0 },
    totalDuration: { type: Number, required: true, min: 5 },

    notes: { type: String, trim: true, default: '' },

    status: { type: String, enum: BOOKING_STATUSES, default: 'pending', index: true },
    source: { type: String, enum: BOOKING_SOURCES, default: 'website' },

    cancelReason: { type: String, trim: true },
    handledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

// The index that matters most for correctness: fast lookup of everything
// blocking a branch's calendar on a given day, used by both the
// availability check and the double-booking guard on create.
bookingSchema.index({ branch: 1, date: 1, status: 1 });
bookingSchema.index({ branch: 1, date: 1, startTime: 1 });
bookingSchema.index({ createdAt: -1 });

module.exports = mongoose.model('Booking', bookingSchema);
module.exports.BOOKING_STATUSES = BOOKING_STATUSES;
module.exports.BOOKING_SOURCES = BOOKING_SOURCES;
