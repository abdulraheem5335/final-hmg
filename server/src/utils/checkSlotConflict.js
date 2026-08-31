const Booking = require('../models/Booking');
const { timeToMinutes } = require('./time');

/**
 * Returns true if [startTime, endTime) on `date` at `branchId` overlaps any
 * existing pending/confirmed booking (optionally excluding one booking, for
 * reschedule checks). This is the authoritative guard against double
 * booking - it runs again server-side even though the availability
 * endpoint already filtered the slot list, to close the race window
 * between "browsing" and "submitting".
 */
async function hasSlotConflict({ branchId, date, startTime, endTime, bufferMinutes = 0, excludeBookingId }) {
  const query = { branch: branchId, date, status: { $in: ['pending', 'confirmed'] } };
  if (excludeBookingId) query._id = { $ne: excludeBookingId };

  const candidates = await Booking.find(query).select('startTime endTime').lean();

  const start = timeToMinutes(startTime);
  const end = timeToMinutes(endTime);

  return candidates.some((b) => {
    const bs = timeToMinutes(b.startTime);
    const be = timeToMinutes(b.endTime);
    return start < be + bufferMinutes && end + bufferMinutes > bs;
  });
}

module.exports = { hasSlotConflict };
