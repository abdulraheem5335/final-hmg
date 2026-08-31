const router = require('express').Router();
const ctrl = require('../controllers/branch.controller');
const validate = require('../middleware/validate.middleware');
const { branchBodySchema, branchPatchSchema } = require('../validators/branch.validator');
const { requireAuth, requireRole, attachUserIfPresent } = require('../middleware/auth.middleware');

router.get('/', attachUserIfPresent, ctrl.listBranches);
router.get('/:id', ctrl.getBranch);
router.post('/', requireAuth, requireRole('superadmin'), validate(branchBodySchema), ctrl.createBranch);
// No requireRole here on purpose: a branch admin IS allowed to PATCH,
// but only their own branch and only a restricted field set - a
// decision that can't be expressed as a static role check, so it's
// enforced inside the controller (see BRANCH_ADMIN_EDITABLE_FIELDS).
router.patch('/:id', requireAuth, validate(branchPatchSchema), ctrl.updateBranch);
router.delete('/:id', requireAuth, requireRole('superadmin'), ctrl.deleteBranch);

module.exports = router;
