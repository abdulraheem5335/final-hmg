const Customer = require('../models/Customer');
const Booking = require('../models/Booking');

/**
 * Recomputes a customer's stats from the Booking collection (source of
 * truth) and upserts the Customer document. Called after every booking
 * create/status-change so admin list views stay fast without risking
 * stale counters drifting from reality.
 */
async function syncCustomerStats(phone, name) {
  if (!phone) return null;

  const bookings = await Booking.find({ 'customer.phone': phone }).lean();

  const totalBookings = bookings.length;
  const completedBookings = bookings.filter((b) => b.status === 'completed').length;
  const cancelledBookings = bookings.filter((b) => b.status === 'cancelled' || b.status === 'no_show').length;
  const totalSpent = bookings
    .filter((b) => b.status === 'completed')
    .reduce((sum, b) => sum + (b.totalPrice || 0), 0);

  const lastVisit = bookings
    .filter((b) => b.status === 'completed')
    .map((b) => b.date)
    .sort()
    .pop();

  const serviceCounts = new Map();
  for (const b of bookings) {
    for (const s of b.services || []) {
      serviceCounts.set(s.name, (serviceCounts.get(s.name) || 0) + 1);
    }
  }
  const favouriteServiceNames = [...serviceCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([name]) => name);

  // Every distinct branch this customer has a booking at, regardless of
  // status - used to scope a branch admin's customer list (see
  // server/src/utils/branchScope.js and customer.controller.js).
  const branches = [...new Set(bookings.map((b) => String(b.branch)))];

  const customer = await Customer.findOneAndUpdate(
    { phone },
    {
      $set: {
        name,
        totalBookings,
        completedBookings,
        cancelledBookings,
        totalSpent,
        lastVisit: lastVisit ? new Date(lastVisit) : undefined,
        favouriteServiceNames,
        branches,
      },
      $setOnInsert: { phone },
    },
    { upsert: true, new: true }
  );

  return customer;
}

module.exports = { syncCustomerStats };
