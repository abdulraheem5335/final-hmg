const router = require('express').Router();
const ctrl = require('../controllers/availability.controller');
const validate = require('../middleware/validate.middleware');
const { availabilityQuerySchema } = require('../validators/booking.validator');

router.get('/', validate(availabilityQuerySchema, 'query'), ctrl.getAvailability);

module.exports = router;
