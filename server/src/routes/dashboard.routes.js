const router = require('express').Router();
const ctrl = require('../controllers/dashboard.controller');
const { requireAuth, scopeToBranch } = require('../middleware/auth.middleware');

router.get('/overview', requireAuth, scopeToBranch, ctrl.getOverview);
router.get('/notifications', requireAuth, scopeToBranch, ctrl.listNotifications);
router.patch('/notifications/read-all', requireAuth, scopeToBranch, ctrl.markAllNotificationsRead);
router.patch('/notifications/:id/read', requireAuth, scopeToBranch, ctrl.markNotificationRead);

module.exports = router;
