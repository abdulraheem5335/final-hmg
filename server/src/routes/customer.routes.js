const router = require('express').Router();
const ctrl = require('../controllers/customer.controller');
const { requireAuth, scopeToBranch } = require('../middleware/auth.middleware');

router.get('/', requireAuth, scopeToBranch, ctrl.listCustomers);
router.get('/:id', requireAuth, scopeToBranch, ctrl.getCustomer);

module.exports = router;
