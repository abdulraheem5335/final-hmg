const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['new_booking', 'booking_cancelled', 'booking_updated'], required: true },
    message: { type: String, required: true },
    relatedBooking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking' },
    // The branch this notification is about, so a branch admin's feed can
    // be filtered to just their own branch (see server/src/utils/branchScope.js).
    // Not `required` at the schema level so notifications created before
    // this migration (branch-less) don't fail to load - they just won't
    // show up for branch-scoped users. See README migration note.
    branch: { type: mongoose.Schema.Types.ObjectId, ref: 'Branch', index: true },
    isRead: { type: Boolean, default: false },
  },
  { timestamps: true }
);

notificationSchema.index({ isRead: 1, createdAt: -1 });
notificationSchema.index({ branch: 1, createdAt: -1 });

module.exports = mongoose.model('Notification', notificationSchema);
