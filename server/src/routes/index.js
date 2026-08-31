const router = require('express').Router();

router.use('/auth', require('./auth.routes'));
router.use('/services', require('./service.routes'));
router.use('/branches', require('./branch.routes'));
router.use('/availability', require('./availability.routes'));
router.use('/bookings', require('./booking.routes'));
router.use('/customers', require('./customer.routes'));
router.use('/gallery', require('./gallery.routes'));
router.use('/uploads', require('./upload.routes'));
router.use('/reviews', require('./review.routes'));
router.use('/faqs', require('./faq.routes'));
router.use('/settings', require('./settings.routes'));
router.use('/dashboard', require('./dashboard.routes'));

router.get('/health', (req, res) => {
  res.json({ success: true, data: { status: 'ok', time: new Date().toISOString() } });
});

module.exports = router;
