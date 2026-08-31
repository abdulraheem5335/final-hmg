const router = require('express').Router();
const ctrl = require('../controllers/service.controller');
const validate = require('../middleware/validate.middleware');
const { serviceBodySchema, servicePatchSchema } = require('../validators/service.validator');
const { requireAuth, requireRole, attachUserIfPresent } = require('../middleware/auth.middleware');

router.get('/', attachUserIfPresent, ctrl.listServices);
router.get('/:id', ctrl.getService);
router.post('/', requireAuth, requireRole('superadmin'), validate(serviceBodySchema), ctrl.createService);
router.patch('/:id', requireAuth, requireRole('superadmin'), validate(servicePatchSchema), ctrl.updateService);
router.delete('/:id', requireAuth, requireRole('superadmin'), ctrl.deleteService);

module.exports = router;
