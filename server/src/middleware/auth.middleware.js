const jwt = require('jsonwebtoken');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const User = require('../models/User');
const asyncHandler = require('../utils/asyncHandler');
const { resolveBookingBranchFilter, isBranchScoped } = require('../utils/branchScope');

function extractAccessToken(req) {
  if (req.cookies && req.cookies.hmg_at) return req.cookies.hmg_at;
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) return header.slice(7);
  return null;
}

/** Requires a valid access token. Attaches req.user (safe fields only). */
const requireAuth = asyncHandler(async (req, res, next) => {
  const token = extractAccessToken(req);
  if (!token) throw ApiError.unauthorized('Please sign in to continue.', { code: 'NO_TOKEN' });

  let payload;
  try {
    payload = jwt.verify(token, env.jwtSecret);
  } catch (err) {
    const code = err.name === 'TokenExpiredError' ? 'TOKEN_EXPIRED' : 'TOKEN_INVALID';
    throw ApiError.unauthorized('Your session has expired. Please sign in again.', { code });
  }

  const user = await User.findById(payload.sub);
  if (!user || !user.isActive) {
    throw ApiError.unauthorized('This account is no longer active.', { code: 'ACCOUNT_INACTIVE' });
  }

  req.user = user;
  next();
});

/** Restricts a route to one or more roles. Use after requireAuth. */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return next(ApiError.unauthorized());
    if (!roles.includes(req.user.role)) {
      return next(ApiError.forbidden("Your account doesn't have permission to do that."));
    }
    next();
  };
}

/**
 * Attaches req.user if a valid token is present, but never blocks the
 * request otherwise. Used on public GET endpoints (services, branches,
 * gallery, reviews, FAQs) so an authenticated admin can pass
 * includeInactive=true while anonymous visitors just see the live data.
 */
const attachUserIfPresent = asyncHandler(async (req, res, next) => {
  const token = extractAccessToken(req);
  if (!token) return next();
  try {
    const payload = jwt.verify(token, env.jwtSecret);
    const user = await User.findById(payload.sub);
    if (user && user.isActive) req.user = user;
  } catch {
    // Invalid/expired token on a public route: just proceed as anonymous.
  }
  next();
});

/**
 * Forces every branch-scoped controller to filter by the logged-in
 * user's own branch, never by a client-supplied query param. Use after
 * requireAuth on any route that touches bookings, dashboard stats,
 * notifications, or customers.
 *
 * Sets:
 *   req.branchFilter - a branch id string to force-filter by, or null
 *                       (superadmin with no ?branch= query param: no filter)
 *   req.isBranchScoped - true for admin/staff, false for superadmin
 *
 * Controllers must build their Mongo filters from req.branchFilter, not
 * from req.query.branch directly - see server/src/utils/branchScope.js.
 */
function scopeToBranch(req, res, next) {
  if (!req.user) return next(ApiError.unauthorized());
  req.branchFilter = resolveBookingBranchFilter(req.user, req.query && req.query.branch);
  req.isBranchScoped = isBranchScoped(req.user);
  next();
}

module.exports = { requireAuth, requireRole, attachUserIfPresent, scopeToBranch, extractAccessToken };
