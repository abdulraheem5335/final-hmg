const mongoose = require('mongoose');

const settingSchema = new mongoose.Schema(
  {
    // Enforced singleton via a fixed key - see statics.getSingleton().
    key: { type: String, default: 'singleton', unique: true },

    businessName: { type: String, default: 'HMG by Salman' },
    phone: { type: String, default: '' },
    whatsapp: { type: String, default: '' },
    email: { type: String, default: '' },
    instagram: { type: String, default: '' },

    bookingRules: {
      minNoticeMinutes: { type: Number, default: 30 },
      maxAdvanceDays: { type: Number, default: 30 },
      slotIntervalMinutes: { type: Number, default: 15 },
      bufferMinutes: { type: Number, default: 0 },
    },
    cancellationPolicy: {
      type: String,
      default: 'Appointments can be cancelled or rescheduled up to 2 hours before the booking time.',
    },

    currency: { type: String, default: 'PKR' },
    timezone: { type: String, default: 'Asia/Karachi' },

    // Light CMS - lets the owner tweak headline copy without a redeploy.
    content: {
      hero: {
        headline: { type: String, default: 'Precision grooming.\nMade for you.' },
        description: {
          type: String,
          default: 'Premium haircuts, beard sculpting, shaves and grooming experiences across Sargodha.',
        },
        ctaPrimaryLabel: { type: String, default: 'Book an Appointment' },
        ctaSecondaryLabel: { type: String, default: 'Explore Services' },
      },
      story: {
        title: { type: String, default: 'The HMG Ritual' },
        description: { type: String, default: 'Walk in unsure. Walk out certain.' },
        image: { type: String, default: '' },
      },
    },
  },
  { timestamps: true }
);

settingSchema.statics.getSingleton = async function getSingleton() {
  let doc = await this.findOne({ key: 'singleton' });
  if (!doc) doc = await this.create({ key: 'singleton' });
  return doc;
};

module.exports = mongoose.model('Setting', settingSchema);
