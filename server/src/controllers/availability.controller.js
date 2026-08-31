const Branch = require('../models/Branch');
const Service = require('../models/Service');
const Booking = require('../models/Booking');
const Setting = require('../models/Setting');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { generateSlots, groupSlotsByPeriod } = require('../utils/slotGenerator');
const { getDayOfWeekFromDateString, getDateStringInTZ, getNowMinutesInTZ } = require('../utils/time');
const env = require('../config/env');

// GET /api/availability?branch=<id>&date=YYYY-MM-DD&services=id1,id2
const getAvailability = asyncHandler(async (req, res) => {
  const { branch: branchId, date, services: serviceIds } = req.query;

  const [branch, services, settings] = await Promise.all([
    Branch.findById(branchId),
    Service.find({ _id: { $in: serviceIds }, isActive: true }),
    Setting.getSingleton(),
  ]);

  if (!branch || !branch.isActive) {
    throw ApiError.notFound('This branch is not available for booking right now.');
  }
  if (services.length !== serviceIds.length) {
    throw ApiError.badRequest('One or more selected services are no longer available.', { code: 'SERVICE_UNAVAILABLE' });
  }

  const todayStr = getDateStringInTZ(new Date(), settings.timezone || env.timezone);
  const maxDate = new Date();
  maxDate.setDate(maxDate.getDate() + (settings.bookingRules?.maxAdvanceDays ?? 30));
  const maxDateStr = getDateStringInTZ(maxDate, settings.timezone || env.timezone);

  if (date < todayStr) {
    throw ApiError.badRequest("That date has already passed. Please choose a date from today onward.", { code: 'DATE_IN_PAST' });
  }
  if (date > maxDateStr) {
    throw ApiError.badRequest(
      `Bookings can only be made up to ${settings.bookingRules?.maxAdvanceDays ?? 30} days in advance.`,
      { code: 'DATE_TOO_FAR' }
    );
  }

  const totalDurationMinutes = services.reduce((sum, s) => sum + s.duration, 0);
  const totalPrice = services.reduce((sum, s) => sum + s.price, 0);

  const dayIdx = getDayOfWeekFromDateString(date);
  const hours = branch.openingHours.find((d) => d.day === dayIdx);
  const isClosed = !hours || hours.isClosed;

  const existingBookings = await Booking.find({
    branch: branch._id,
    date,
    status: { $in: ['pending', 'confirmed'] },
  })
    .select('startTime endTime')
    .lean();

  const isToday = date === todayStr;
  const nowMinutes = isToday ? getNowMinutesInTZ(new Date(), settings.timezone || env.timezone) : 0;

  const flatSlots = isClosed
    ? []
    : generateSlots({
        isClosed: false,
        openTime: hours.open,
        closeTime: hours.close,
        totalDurationMinutes,
        existingBookings,
        slotIntervalMinutes: settings.bookingRules?.slotIntervalMinutes ?? 15,
        bufferMinutes: settings.bookingRules?.bufferMinutes ?? 0,
        isToday,
        nowMinutes,
        minNoticeMinutes: settings.bookingRules?.minNoticeMinutes ?? 30,
      });

  res.json({
    success: true,
    data: {
      branch: { id: branch._id, name: branch.name },
      date,
      isClosed,
      totalDurationMinutes,
      totalPrice,
      slots: groupSlotsByPeriod(flatSlots),
    },
  });
});

module.exports = { getAvailability };
