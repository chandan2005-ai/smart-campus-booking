const express = require('express');
const { getResources, getResourceBookings } = require('../controllers/resourceController');
const { requireAuth } = require('../middleware/auth');
const router = express.Router();
router.use(requireAuth);
router.get('/', getResources);
router.get('/:id/bookings', getResourceBookings);
module.exports = router;
