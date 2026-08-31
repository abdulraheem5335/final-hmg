const Customer = require('../models/Customer');
const Booking = require('../models/Booking');
const ApiError = require('../utils/ApiError');
const asyncHandler = require('../utils/asyncHandler');
const { canAccessBranch } = require('../utils/branchScope');

// GET /api/customers?q=&page=&limit=
// Customer identity is shared/global (deduped by phone) since the same
// client may visit more than one branch - but a branch-scoped user's
// list is filtered down to customers who have at least one booking at
// THEIR branch specifically (Customer.branches, recomputed by
// utils/customerStats.js). This is a reasonable default, not a business
// decision that's been confirmed with the owner - see the accompanying
// summary for the alternative (fully siloed per-branch customer records).
const listCustomers = asyncHandler(async (req, res) => {
  const { q, page = 1, limit = 25 } = req.query;
  const filter = {};
  if (q) {
    filter.$or = [{ name: { $regex: q, $options: 'i' } }, { phone: { $regex: q, $options: 'i' } }];
  }
  if (req.branchFilter) filter.branches = req.branchFilter;

  const pageNum = Math.max(1, parseInt(page, 10) || 1);
  const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 25));

  const [customers, total] = await Promise.all([
    Customer.find(filter)
      .sort({ lastVisit: -1, totalBookings: -1 })
      .skip((pageNum - 1) * limitNum)
      .limit(limitNum),
    Customer.countDocuments(filter),
  ]);

  res.json({
    success: true,
    data: customers,
    pagination: { page: pageNum, limit: limitNum, total, pages: Math.ceil(total / limitNum) },
  });
});

// GET /api/customers/:id
const getCustomer = asyncHandler(async (req, res) => {
  const customer = await Customer.findById(req.params.id);
  if (!customer) throw ApiError.notFound('This customer could not be found.');
  if (req.branchFilter && !customer.branches.some((b) => canAccessBranch(req.user, b))) {
    throw ApiError.notFound('This customer could not be found.');
  }

  const bookingFilter = { 'customer.phone': customer.phone };
  // A branch admin sees this customer's history at THEIR branch only -
  // not their visits to other HMG locations.
  if (req.branchFilter) bookingFilter.branch = req.branchFilter;

  const bookings = await Booking.find(bookingFilter)
    .populate('branch', 'name')
    .sort({ date: -1, startTime: -1 })
    .limit(50);

  res.json({ success: true, data: { customer, bookings } });
});

module.exports = { listCustomers, getCustomer };
