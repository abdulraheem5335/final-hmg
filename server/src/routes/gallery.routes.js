const router = require('express').Router();
const ctrl = require('../controllers/gallery.controller');
const validate = require('../middleware/validate.middleware');
const { galleryBodySchema, galleryPatchSchema } = require('../validators/misc.validator');
const { requireAuth, requireRole, attachUserIfPresent } = require('../middleware/auth.middleware');

router.get('/', attachUserIfPresent, ctrl.listGallery);
router.post('/', requireAuth, requireRole('superadmin'), validate(galleryBodySchema), ctrl.createGalleryImage);
router.patch('/:id', requireAuth, requireRole('superadmin'), validate(galleryPatchSchema), ctrl.updateGalleryImage);
router.delete('/:id', requireAuth, requireRole('superadmin'), ctrl.deleteGalleryImage);

module.exports = router;
