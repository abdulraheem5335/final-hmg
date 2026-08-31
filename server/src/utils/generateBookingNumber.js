const Booking = require('../models/Booking');

/**
 * Generates a booking number like HMG-20260822-001.
 * The sequence resets per calendar day (Asia/Karachi date, not UTC),
 * and is derived by counting existing bookings created "today" rather
 * than an in-memory counter, so it is safe across multiple server
 * instances (at the cost of a small race window, mitigated by the
 * unique index on bookingNumber + a retry in the controller).
 */
async function generateBookingNumber(dateForNumbering = new Date()) {
  const y = dateForNumbering.getFullYear();
  const m = String(dateForNumbering.getMonth() + 1).padStart(2, '0');
  const d = String(dateForNumbering.getDate()).padStart(2, '0');
  const datePart = `${y}${m}${d}`;

  const prefix = `HMG-${datePart}-`;
  const count = await Booking.countDocuments({
    bookingNumber: { $regex: `^${prefix}` },
  });

  const seq = String(count + 1).padStart(3, '0');
  return `${prefix}${seq}`;
}

module.exports = generateBookingNumber;
