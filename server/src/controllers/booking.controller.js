const Booking = require('../models/Booking');
const Branch = require('../models/Branch');
const Service = require('../models/Service');
const Setting = require('../models/Setting');
const Notification = require('../models/Notification');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const generateBookingNumber = require('../utils/generateBookingNumber');
const { hasSlotConflict } = require('../utils/checkSlotConflict');
const { syncCustomerStats } = require('../utils/customerStats');
const { buildBookingWhatsAppLink } = require('../utils/whatsapp');
const { timeToMinutes, minutesToTime, getDayOfWeekFromDateString, getDateStringInTZ, getNowMinutesInTZ, formatFriendlyDate } = require('../utils/time');
const { canAccessBranch } = require('../utils/branchScope');
const env = require('../config/env');

/** Validates a candidate date/time against branch hours, notice window and advance-booking window. Throws ApiError on failure. */
async function validateBookableSlot({ branch, settings, date, startTime, totalDurationMinutes }) {
  const todayStr = getDateStringInTZ(new Date(), settings.timezone || env.timezone);
  const maxDate = new Date();
  maxDate.setDate(maxDate.getDate() + (settings.bookingRules?.maxAdvanceDays ?? 30));
  const maxDateStr = getDateStringInTZ(maxDate, settings.timezone || env.timezone);

  if (date < todayStr) {
    throw ApiError.badRequest('That date has already passed. Please choose a date from today onward.', { code: 'DATE_IN_PAST' });
  }
  if (date > maxDateStr) {
    throw ApiError.badRequest(
      `Bookings can only be made up to ${settings.bookingRules?.maxAdvanceDays ?? 30} days in advance.`,
      { code: 'DATE_TOO_FAR' }
    );
  }

  const dayIdx = getDayOfWeekFromDateString(date);
  const hours = branch.openingHours.find((d) => d.day === dayIdx);
  if (!hours || hours.isClosed) {
    throw ApiError.badRequest(`${branch.name} is closed on that day. Please choose a different date.`, { code: 'BRANCH_CLOSED' });
  }

  const startMin = timeToMinutes(startTime);
  const endMin = startMin + totalDurationMinutes;
  if (startMin < timeToMinutes(hours.open) || endMin > timeToMinutes(hours.close)) {
    throw ApiError.badRequest('That time falls outside branch opening hours for the selected services.', { code: 'OUTSIDE_HOURS' });
  }

  const isToday = date === todayStr;
  if (isToday) {
    const nowMinutes = getNowMinutesInTZ(new Date(), settings.timezone || env.timezone);
    const minNotice = settings.bookingRules?.minNoticeMinutes ?? 30;
    if (startMin < nowMinutes + minNotice) {
      throw ApiError.badRequest(
        `Same-day bookings need at least ${minNotice} minutes' notice. Please choose a later time.`,
        { code: 'INSUFFICIENT_NOTICE' }
      );
    }
  }

  return { endTime: minutesToTime(endMin) };
}

// POST /api/bookings (public, guest booking - no account required)
const createBooking = asyncHandler(async (req, res) => {
  const { branch: branchId, services: serviceIds, date, startTime, customer, notes, source } = req.body;

  const [branch, services, settings] = await Promise.all([
    Branch.findById(branchId),
    Service.find({ _id: { $in: serviceIds }, isActive: true }),
    Setting.getSingleton(),
  ]);

  if (!branch || !branch.isActive) throw ApiError.notFound('This branch is not available for booking right now.');
  if (services.length !== serviceIds.length) {
    throw ApiError.badRequest('One or more selected services are no longer available. Please refresh and try again.', {
      code: 'SERVICE_UNAVAILABLE',
    });
  }

  const totalDurationMinutes = services.reduce((sum, s) => sum + s.duration, 0);
  const totalPrice = services.reduce((sum, s) => sum + s.price, 0);

  const { endTime } = await validateBookableSlot({ branch, settings, date, startTime, totalDurationMinutes });

  const conflict = await hasSlotConflict({
    branchId: branch._id,
    date,
    startTime,
    endTime,
    bufferMinutes: settings.bookingRules?.bufferMinutes ?? 0,
  });
  if (conflict) {
    throw ApiError.conflict('That time slot was just taken by another booking. Please choose a different time.', {
      code: 'SLOT_CONFLICT',
    });
  }

  // Retry a couple of times in the rare case two requests generate the
  // same daily sequence number in the same instant (unique index catches it).
  let booking;
  for (let attempt = 0; attempt < 3 && !booking; attempt += 1) {
    const bookingNumber = await generateBookingNumber();
    try {
      // eslint-disable-next-line no-await-in-loop
      booking = await Booking.create({
        bookingNumber,
        customer: { name: customer.name, phone: customer.phone, email: customer.email || '' },
        branch: branch._id,
        services: services.map((s) => ({ service: s._id, name: s.name, price: s.price, duration: s.duration })),
        date,
        startTime,
        endTime,
        totalPrice,
        totalDuration: totalDurationMinutes,
        notes: notes || '',
        status: 'pending',
        source: source || 'website',
      });
    } catch (err) {
      if (err.code !== 11000) throw err;
    }
  }
  if (!booking) throw ApiError.internal("We couldn't generate a booking number. Please try again.");

  await syncCustomerStats(customer.phone, customer.name);

  await Notification.create({
    type: 'new_booking',
    message: `New booking ${booking.bookingNumber} - ${customer.name} at ${branch.name}, ${formatFriendlyDate(date)}.`,
    relatedBooking: booking._id,
    branch: branch._id,
  });

  const whatsappLink = buildBookingWhatsAppLink({
    whatsappNumber: settings.whatsapp || env.whatsappNumber,
    branchName: branch.name,
    serviceNames: services.map((s) => s.name),
    dateLabel: formatFriendlyDate(date),
    startTime,
    customerName: customer.name,
    customerPhone: customer.phone,
    bookingNumber: booking.bookingNumber,
  });

  res.status(201).json({
    success: true,
    data: {
      booking,
      dateLabel: formatFriendlyDate(date),
      whatsappLink,
    },
  });
});

function normalizePhone(p) {
  // Booking numbers alone are guessable (sequential per day), so lookups
  // require the phone as a shared secret too. Customers may type it as
  // 03xxxxxxxxx or +923xxxxxxxxx, so compare a normalized form.
  return String(p || '').trim().replace(/^\+92/, '0');
}

// POST /api/bookings/lookup (public, guest) - find a booking by number +
// phone so a customer who closed the tab (or is on a different device)
// can still see their booking status without an account.
const lookupBooking = asyncHandler(async (req, res) => {
  const { bookingNumber, phone } = req.body;

  const booking = await Booking.findOne({ bookingNumber }).populate('branch', 'name address city');

  // Identical "not found" response whether the number doesn't exist or the
  // phone doesn't match it, so this endpoint can't be used to confirm
  // which booking numbers are real or fish for someone else's details.
  if (!booking || normalizePhone(booking.customer.phone) !== normalizePhone(phone)) {
    throw ApiError.notFound("We couldn't find a booking with that number and phone number. Please double-check and try again.");
  }

  res.json({
    success: true,
    data: { booking, dateLabel: formatFriendlyDate(booking.date) },
  });
});

// GET /api/bookings (admin) - filters: date, branch, status, service, q (name/phone search), page, limit
// NOTE: branch scoping is enforced via req.branchFilter (set by the
// scopeToBranch middleware), never from req.query.branch directly - a
// branch admin passing a different ?branch= id is silently ignored, not
// honored. Only a superadmin's ?branch= query param has any effect.
const listBookings = asyncHandler(async (req, res) => {
  const { date, dateFrom, dateTo, status, service, q, page = 1, limit = 25 } = req.query;

  const filter = {};
  if (date) filter.date = date;
  if (dateFrom || dateTo) {
    filter.date = {};
    if (dateFrom) filter.date.$gte = dateFrom;
    if (dateTo) filter.date.$lte = dateTo;
  }
  if (req.branchFilter) filter.branch = req.branchFilter;
  if (status) filter.status = status;
  if (service) filter['services.service'] = service;
  if (q) {
    filter.$or = [
      { 'customer.name': { $regex: q, $options: 'i' } },
      { 'customer.phone': { $regex: q, $options: 'i' } },
      { bookingNumber: { $regex: q, $options: 'i' } },
    ];
  }

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));

  const [bookings, total] = await Promise.all([
    Booking.find(filter)
      .populate('branch', 'name slug')
      .sort({ date: -1, startTime: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Booking.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: bookings,
    pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
  });
});

const getBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id).populate('branch').populate('handledBy', 'name email');
  if (!booking) throw ApiError.notFound('This booking could not be found.');
  // Branch-scoped users get the same 404 as a truly missing booking,
  // rather than a 403, so the response doesn't confirm that a booking
  // exists at a branch they can't see.
  if (!canAccessBranch(req.user, booking.branch._id)) throw ApiError.notFound('This booking could not be found.');
  res.json({ success: true, data: booking });
});

const VALID_TRANSITIONS = {
  pending: ['confirmed', 'cancelled', 'no_show'],
  confirmed: ['completed', 'cancelled', 'no_show'],
  completed: [],
  cancelled: ['pending'],
  no_show: ['pending'],
};

// PATCH /api/bookings/:id (admin) - status transitions
const updateBookingStatus = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw ApiError.notFound('This booking could not be found.');
  if (!canAccessBranch(req.user, booking.branch)) throw ApiError.notFound('This booking could not be found.');

  const { status, cancelReason } = req.body;
  const allowed = VALID_TRANSITIONS[booking.status] || [];
  if (status !== booking.status && !allowed.includes(status)) {
    throw ApiError.badRequest(`A booking that is "${booking.status}" cannot be moved directly to "${status}".`, {
      code: 'INVALID_TRANSITION',
    });
  }

  booking.status = status;
  if (status === 'cancelled' && cancelReason) booking.cancelReason = cancelReason;
  booking.handledBy = req.user._id;
  await booking.save();

  await syncCustomerStats(booking.customer.phone, booking.customer.name);

  if (status === 'cancelled') {
    await Notification.create({
      type: 'booking_cancelled',
      message: `Booking ${booking.bookingNumber} was cancelled.`,
      relatedBooking: booking._id,
      branch: booking.branch,
    });
  }

  res.json({ success: true, data: booking });
});

// PATCH /api/bookings/:id/reschedule (admin)
const rescheduleBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id).populate('branch');
  if (!booking) throw ApiError.notFound('This booking could not be found.');
  if (!canAccessBranch(req.user, booking.branch._id)) throw ApiError.notFound('This booking could not be found.');
  if (!['pending', 'confirmed'].includes(booking.status)) {
    throw ApiError.badRequest('Only pending or confirmed bookings can be rescheduled.', { code: 'INVALID_TRANSITION' });
  }

  const { date, startTime } = req.body;
  const settings = await Setting.getSingleton();

  const { endTime } = await validateBookableSlot({
    branch: booking.branch,
    settings,
    date,
    startTime,
    totalDurationMinutes: booking.totalDuration,
  });

  const conflict = await hasSlotConflict({
    branchId: booking.branch._id,
    date,
    startTime,
    endTime,
    bufferMinutes: settings.bookingRules?.bufferMinutes ?? 0,
    excludeBookingId: booking._id,
  });
  if (conflict) {
    throw ApiError.conflict('That time slot is already taken. Please choose a different time.', { code: 'SLOT_CONFLICT' });
  }

  booking.date = date;
  booking.startTime = startTime;
  booking.endTime = endTime;
  booking.handledBy = req.user._id;
  await booking.save();

  await Notification.create({
    type: 'booking_updated',
    message: `Booking ${booking.bookingNumber} was rescheduled to ${formatFriendlyDate(date)}.`,
    relatedBooking: booking._id,
    branch: booking.branch._id,
  });

  res.json({ success: true, data: booking });
});

// DELETE /api/bookings/:id (admin, restricted) - hard delete for erroneous/test entries only.
// Normal flow should use status=cancelled so history and customer stats stay accurate.
const deleteBooking = asyncHandler(async (req, res) => {
  const existing = await Booking.findById(req.params.id);
  if (!existing) throw ApiError.notFound('This booking could not be found.');
  if (!canAccessBranch(req.user, existing.branch)) throw ApiError.notFound('This booking could not be found.');

  const booking = await Booking.findByIdAndDelete(req.params.id);
  await syncCustomerStats(booking.customer.phone, booking.customer.name);
  res.json({ success: true, data: { message: 'Booking permanently deleted.' } });
});

module.exports = {
  createBooking,
  lookupBooking,
  listBookings,
  getBooking,
  updateBookingStatus,
  rescheduleBooking,
  deleteBooking,
};
