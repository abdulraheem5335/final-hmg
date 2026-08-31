const router = require('express').Router();
const ctrl = require('../controllers/upload.controller');
const { upload } = require('../middleware/upload.middleware');
const { requireAuth, requireRole } = require('../middleware/auth.middleware');

router.post('/image', requireAuth, requireRole('superadmin'), upload.single('image'), ctrl.uploadImage);

module.exports = router;
