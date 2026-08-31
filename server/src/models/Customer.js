const mongoose = require('mongoose');

const customerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, unique: true, trim: true, index: true },
    email: { type: String, trim: true, default: '' },
    notes: { type: String, trim: true, default: '' },

    // Denormalized for fast admin list/search views. Recomputed from the
    // Booking collection by utils/customerStats.js whenever a booking is
    // created or its status changes - never written to directly elsewhere.
    totalBookings: { type: Number, default: 0 },
    completedBookings: { type: Number, default: 0 },
    cancelledBookings: { type: Number, default: 0 },
    totalSpent: { type: Number, default: 0 },
    lastVisit: { type: Date },
    favouriteServiceNames: { type: [String], default: [] },
    // Every branch this customer has ever booked at, denormalized the
    // same way as the stats above - recomputed from the Booking
    // collection by utils/customerStats.js, never written to directly.
    // Lets a branch admin's customer list be scoped to "customers who've
    // visited MY branch" while the underlying customer identity (deduped
    // by phone) stays shared across branches, since the same client may
    // visit more than one HMG location.
    branches: { type: [mongoose.Schema.Types.ObjectId], ref: 'Branch', default: [] },
  },
  { timestamps: true }
);

customerSchema.index({ name: 'text', phone: 'text' });
customerSchema.index({ branches: 1 });

module.exports = mongoose.model('Customer', customerSchema);
