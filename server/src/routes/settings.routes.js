const router = require('express').Router();
const ctrl = require('../controllers/settings.controller');
const validate = require('../middleware/validate.middleware');
const { settingsBodySchema } = require('../validators/misc.validator');
const { requireAuth, requireRole } = require('../middleware/auth.middleware');

router.get('/', ctrl.getPublicSettings);
router.get('/admin', requireAuth, requireRole('superadmin'), ctrl.getAdminSettings);
router.patch('/', requireAuth, requireRole('superadmin'), validate(settingsBodySchema), ctrl.updateSettings);

module.exports = router;
