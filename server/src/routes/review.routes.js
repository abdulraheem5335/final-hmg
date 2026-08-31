const router = require('express').Router();
const ctrl = require('../controllers/review.controller');
const validate = require('../middleware/validate.middleware');
const { reviewBodySchema, reviewPatchSchema } = require('../validators/misc.validator');
const { requireAuth, requireRole, attachUserIfPresent } = require('../middleware/auth.middleware');

router.get('/', attachUserIfPresent, ctrl.listReviews);
router.post('/', requireAuth, requireRole('superadmin'), validate(reviewBodySchema), ctrl.createReview);
router.patch('/:id', requireAuth, requireRole('superadmin'), validate(reviewPatchSchema), ctrl.updateReview);
router.delete('/:id', requireAuth, requireRole('superadmin'), ctrl.deleteReview);

module.exports = router;
