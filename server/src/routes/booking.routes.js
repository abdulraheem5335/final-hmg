const router = require('express').Router();
const ctrl = require('../controllers/booking.controller');
const validate = require('../middleware/validate.middleware');
const {
  createBookingSchema,
  updateBookingStatusSchema,
  rescheduleBookingSchema,
  lookupBookingSchema,
} = require('../validators/booking.validator');
const { requireAuth, requireRole, scopeToBranch } = require('../middleware/auth.middleware');
const { bookingCreateLimiter, bookingLookupLimiter } = require('../middleware/rateLimit.middleware');

// Guest booking - no auth required, but rate-limited to curb abuse.
router.post('/', bookingCreateLimiter, validate(createBookingSchema), ctrl.createBooking);

// Guest lookup by booking number + phone - no auth required. Must be
// registered before GET '/:id' below; that route is admin-only anyway,
// but this one is POST so there's no actual path collision.
router.post('/lookup', bookingLookupLimiter, validate(lookupBookingSchema), ctrl.lookupBooking);

// Everything else is admin-only and branch-scoped (scopeToBranch forces
// every query/mutation below to the logged-in user's own branch unless
// they're a superadmin - see server/src/utils/branchScope.js).
router.get('/', requireAuth, scopeToBranch, ctrl.listBookings);
router.get('/:id', requireAuth, scopeToBranch, ctrl.getBooking);
router.patch('/:id', requireAuth, scopeToBranch, validate(updateBookingStatusSchema), ctrl.updateBookingStatus);
router.patch('/:id/reschedule', requireAuth, scopeToBranch, validate(rescheduleBookingSchema), ctrl.rescheduleBooking);
router.delete('/:id', requireAuth, requireRole('admin', 'superadmin'), scopeToBranch, ctrl.deleteBooking);

module.exports = router;
