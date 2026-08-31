const Booking = require('../models/Booking');
const Branch = require('../models/Branch');
const Notification = require('../models/Notification');
const Setting = require('../models/Setting');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { getDateStringInTZ } = require('../utils/time');
const { canAccessBranch } = require('../utils/branchScope');
const env = require('../config/env');

function daysAgoStr(n, tz) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return getDateStringInTZ(d, tz);
}

// GET /api/dashboard/overview
// Branch-scoped users (see scopeToBranch middleware) get every figure
// below computed for their own branch only. mostActiveBranch is omitted
// for them entirely - with exactly one branch in view, "most active" is
// meaningless and would just restate their own branch name.
const getOverview = asyncHandler(async (req, res) => {
  const settings = await Setting.getSingleton();
  const tz = settings.timezone || env.timezone;
  const today = getDateStringInTZ(new Date(), tz);
  const weekStart = daysAgoStr(6, tz);
  const monthStart = daysAgoStr(29, tz);
  const branchClause = req.branchFilter ? { branch: req.branchFilter } : {};

  const [todayBookings, weekBookings, monthBookings, branches] = await Promise.all([
    Booking.find({ date: today, ...branchClause }).lean(),
    Booking.find({ date: { $gte: weekStart, $lte: today }, ...branchClause }).lean(),
    Booking.find({ date: { $gte: monthStart, $lte: today }, ...branchClause }).lean(),
    req.branchFilter ? Promise.resolve([]) : Branch.find({ isActive: true }).select('name').lean(),
  ]);

  const notCancelled = (b) => b.status !== 'cancelled' && b.status !== 'no_show';

  const todayRevenue = todayBookings.filter(notCancelled).reduce((sum, b) => sum + b.totalPrice, 0);
  const weekRevenue = weekBookings.filter((b) => b.status === 'completed').reduce((sum, b) => sum + b.totalPrice, 0);
  const monthRevenue = monthBookings.filter((b) => b.status === 'completed').reduce((sum, b) => sum + b.totalPrice, 0);

  const cancelledOrNoShow = monthBookings.filter((b) => b.status === 'cancelled' || b.status === 'no_show').length;
  const cancellationRate = monthBookings.length ? Math.round((cancelledOrNoShow / monthBookings.length) * 1000) / 10 : 0;

  // Popular services (last 30 days)
  const serviceCounts = new Map();
  for (const b of monthBookings) {
    for (const s of b.services) serviceCounts.set(s.name, (serviceCounts.get(s.name) || 0) + 1);
  }
  const popularServices = [...serviceCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count]) => ({ name, count }));

  // Most active branch (last 30 days) - superadmin view only, see comment above.
  let mostActiveBranch = null;
  if (!req.branchFilter) {
    const branchCounts = new Map();
    for (const b of monthBookings) {
      const key = String(b.branch);
      branchCounts.set(key, (branchCounts.get(key) || 0) + 1);
    }
    if (branchCounts.size) {
      const [branchId, count] = [...branchCounts.entries()].sort((a, b) => b[1] - a[1])[0];
      const branch = branches.find((br) => String(br._id) === branchId);
      mostActiveBranch = { branch: branch ? branch.name : 'Unknown', count };
    }
  }

  res.json({
    success: true,
    data: {
      today: {
        bookings: todayBookings.length,
        pending: todayBookings.filter((b) => b.status === 'pending').length,
        confirmed: todayBookings.filter((b) => b.status === 'confirmed').length,
        completed: todayBookings.filter((b) => b.status === 'completed').length,
        revenue: todayRevenue,
      },
      week: { bookings: weekBookings.length, revenue: weekRevenue },
      month: { bookings: monthBookings.length, revenue: monthRevenue },
      popularServices,
      mostActiveBranch,
      cancellationRate,
      currency: settings.currency,
    },
  });
});

// GET /api/dashboard/notifications?unreadOnly=true
const listNotifications = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.unreadOnly === 'true') filter.isRead = false;
  if (req.branchFilter) filter.branch = req.branchFilter;
  const notifications = await Notification.find(filter).sort({ createdAt: -1 }).limit(50);
  const unreadCount = await Notification.countDocuments({ isRead: false, ...(req.branchFilter ? { branch: req.branchFilter } : {}) });
  res.json({ success: true, data: notifications, unreadCount });
});

// PATCH /api/dashboard/notifications/:id/read
const markNotificationRead = asyncHandler(async (req, res) => {
  const notification = await Notification.findById(req.params.id);
  if (!notification) throw ApiError.notFound('This notification could not be found.');
  if (!canAccessBranch(req.user, notification.branch)) throw ApiError.notFound('This notification could not be found.');
  notification.isRead = true;
  await notification.save();
  res.json({ success: true, data: notification });
});

// PATCH /api/dashboard/notifications/read-all
const markAllNotificationsRead = asyncHandler(async (req, res) => {
  const filter = { isRead: false };
  if (req.branchFilter) filter.branch = req.branchFilter;
  await Notification.updateMany(filter, { isRead: true });
  res.json({ success: true, data: { message: 'All notifications marked as read.' } });
});

module.exports = { getOverview, listNotifications, markNotificationRead, markAllNotificationsRead };
