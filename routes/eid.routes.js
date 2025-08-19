const express = require('express');
const router = express.Router();
const eidController = require('../controllers/eid.controller');
const { authenticateJWT } = require('../middleware/auth.middleware');

// EID endpoints
router.get('/hasil-ukur', authenticateJWT, eidController.getEidData);
router.get('/hasil-ukur/:nd', authenticateJWT, eidController.getEidDetail);

module.exports = router; 