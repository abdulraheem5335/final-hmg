const router = require('express').Router();
const ctrl = require('../controllers/faq.controller');
const validate = require('../middleware/validate.middleware');
const { faqBodySchema, faqPatchSchema } = require('../validators/misc.validator');
const { requireAuth, requireRole, attachUserIfPresent } = require('../middleware/auth.middleware');

router.get('/', attachUserIfPresent, ctrl.listFaqs);
router.post('/', requireAuth, requireRole('superadmin'), validate(faqBodySchema), ctrl.createFaq);
router.patch('/:id', requireAuth, requireRole('superadmin'), validate(faqPatchSchema), ctrl.updateFaq);
router.delete('/:id', requireAuth, requireRole('superadmin'), ctrl.deleteFaq);

module.exports = router;
